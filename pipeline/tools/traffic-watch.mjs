// Traffic watch: finds scrapers in the site's traffic and challenges them in Vercel's firewall, so they stop costing ISR
// writes (every page a scraper opens that isn't cached is drawn and stored again). Runs every 3 hours
// (.github/workflows/traffic-watch.yml, started by Supabase's cron job: supabase/migrations/*_traffic_watch_trigger.sql).
//
// Each run looks back to when the last one started (at least WINDOW_HOURS, at most MAX_HOURS), so a late or missed run
// leaves no hours unseen, and judges by the busiest WINDOW_HOURS in a row within that, so a long look-back doesn't
// water down a short burst (Nov 30, 2026: a scraper's one hour at 03:00 UTC, 26,000 ISR write units, fell between
// runs GitHub started 14 hours apart).
//
// A scraper network is one (an ASN: an ISP or a hosting company) whose page requests miss the cache by the hundred
// while its visitors never run the site's script: real browsers send a Web Analytics beacon (…/view) for the pages
// they open, scrapers fetching HTML don't. Norwegian ISPs always send beacons, so they're never flagged. Rate limits
// can't catch these scrapers: they spread their requests over thousands of home IPs, a few each (RCN, Nov 2026: 6,200
// uncached player pages in two days, at most 23 requests an IP, not one beacon).
//
// What it does:
//   - flags new scraper networks: adds them to one firewall rule, "auto: scraper networks" (Challenge: a browser
//     check real visitors pass and scrapers don't) and opens a GitHub issue for each (label scraper-network), with
//     the numbers. The open issues are the list: closing one takes its network out of the rule on the next run;
//     labelling it not-a-scraper as well keeps it from being flagged again.
//   - flags sweeping networks too, the ones that run the script: a network whose page loads in the last SWEEP_HOURS
//     were nearly all uncached (SWEEP_MIN_SHARE of at least SWEEP_MIN_MISSES) is going through the site's long tail
//     page by page, as people don't (they land on the pages others read: 3–6% of the Norwegian ISPs' page loads are
//     uncached). (Dec 2026: once GTT was denied, the same scraper went on from Datacamp, Web2Objects, M247, FDC and
//     more, 92–97% of their page loads uncached, 50–260 a day each, sending beacons, so the beacon test missed it.)
//   - denies the challenged networks that get past the challenge: one whose visitors solve it by the dozen (MIN_SOLVED
//     in WINDOW_HOURS in a row) is a headless browser starting afresh for every page, not people, and is moved to a
//     second rule, "auto: denied scraper networks" (Deny), with a comment on its issue (label denied). That rule is
//     the list of denied networks, each kept while its issue is open: closing the issue lets the network in again.
//     (AS3257 GTT, Dec 2026: from Dec 9 it solved the challenge 375–567 times a day, a page and a fresh browser each
//     time, around the clock, and its visitors ran the script, so they sent beacons.)
//     And a network still sweeping SWEEP_HOURS after it was challenged is denied too: the challenge isn't stopping
//     it (a scraper that can't solve it stops sweeping, and stays challenged).
//     Except one whose issue is labelled challenge-only: a big consumer provider, whose people would be shut out with
//     the scraper, stays challenged whatever it does. (Dec 2026: a scraper on home IPs swept from Comcast, AT&T,
//     Verizon and Deutsche Telekom, 55–135 uncached pages a day each, and the four were denied.)
//   - lets networks go again: one challenged or denied for 30 days without a single request since is taken out, its
//     issue closed.
//   - keeps a per-IP rate limit, "auto: page rate limit per IP": more than 60 full page loads a minute from one IP get
//     429 (not the client-side navigations and prefetches, which carry an RSC header, nor files).
//   - warns when the ISR writes of the last hours are far above the week's (an issue labelled isr-spike; none while
//     one is open), with the networks missing the cache most, for a scraper the beacon test doesn't catch (one that
//     runs the script, or is spread over many networks). A deploy, which starts the cache afresh, can set it off too.
//
// Usage: node tools/traffic-watch.mjs [--dry-run] [--challenge <AS number>]
//   --dry-run: report what it would do, change nothing. --challenge: flag that network now, whatever its traffic.
// The scraper rule keeps condition groups added to it by hand (a user agent pattern, say), so other challenges can live
// in it rather than in rules of their own.
// Env: VERCEL_TOKEN (an access token for the team, allowed to read observability and change the firewall),
//      VERCEL_TEAM_ID, VERCEL_PROJECT_ID; GITHUB_TOKEN and GITHUB_REPOSITORY (set in Actions) for the issues.

const args = process.argv.slice(2);
const option = (name) => (args.includes(name) ? (args[args.indexOf(name) + 1] ?? "") : null);
const DRY = args.includes("--dry-run");
const { VERCEL_TOKEN, VERCEL_TEAM_ID: TEAM, VERCEL_PROJECT_ID: PROJECT, GITHUB_TOKEN, GITHUB_REPOSITORY: REPO } = process.env;
if (!VERCEL_TOKEN || !TEAM || !PROJECT) throw new Error("Set VERCEL_TOKEN, VERCEL_TEAM_ID and VERCEL_PROJECT_ID");
if (!DRY && (!GITHUB_TOKEN || !REPO)) throw new Error("Set GITHUB_TOKEN and GITHUB_REPOSITORY (or use --dry-run)");

/** The hours in a row a network's uncached requests and the ISR writes are judged by, and the least a run looks back
 *  (runs are 3 hours apart, so each hour is seen at least twice) */
const WINDOW_HOURS = 6;
/** The most a run looks back, after a gap in the runs */
const MAX_HOURS = 24;
/** Uncached page requests from one network in WINDOW_HOURS in a row before it can be flagged */
const MIN_MISSES = 150;
/** Beacons per page request below which a network's visitors don't run the script */
const MAX_BEACON_RATIO = 0.01;
/** A sweep: in the last SWEEP_HOURS, at least SWEEP_MIN_MISSES uncached page loads from one network, and at least
 *  SWEEP_MIN_SHARE of its page loads */
const SWEEP_HOURS = 24;
const SWEEP_MIN_MISSES = 75;
const SWEEP_MIN_SHARE = 0.8;
/** Challenges solved from one challenged network in WINDOW_HOURS in a row before it's denied (people on it solve a few;
 *  GTT's headless browsers about 140) */
const MIN_SOLVED = 50;
/** Days a challenged network must stay away before it's let go */
const QUIET_DAYS = 30;
/** ISR writes in the window, against the week's average for as many hours, that count as a spike, and the least */
const SPIKE_FACTOR = 3;
const SPIKE_MIN_UNITS = 15000;
/** Never flagged: Google, Microsoft, Apple and Meta, whose link-preview and other fetchers may not name themselves */
const NEVER = new Set(["15169", "8075", "714", "32934"]);

const SCRAPER_RULE = "auto: scraper networks";
const DENY_RULE = "auto: denied scraper networks";
const RATE_RULE = "auto: page rate limit per IP";
const RATE_RULE_VALUE = {
  name: RATE_RULE,
  description: "Kept by pipeline/tools/traffic-watch.mjs: more than 60 full page loads a minute from one IP get 429",
  active: true,
  conditionGroup: [
    {
      conditions: [
        { type: "path", op: "pre", value: "/_next/", neg: true },
        { type: "path", op: "re", value: "\\.[A-Za-z0-9]+$", neg: true },
        { type: "header", key: "rsc", op: "ex", neg: true },
      ],
    },
  ],
  action: { mitigate: { action: "rate_limit", rateLimit: { algo: "fixed_window", window: 60, limit: 60, keys: ["ip"], action: "rate_limit" } } },
};
const LABEL = { scraper: "scraper-network", allowed: "not-a-scraper", challengeOnly: "challenge-only", denied: "denied", spike: "isr-spike" };

// ---- Vercel ----

async function vercel(method, path, body) {
  const url = new URL(`https://api.vercel.com${path}`);
  url.searchParams.set("teamId", TEAM);
  const res = await fetch(url, {
    method,
    headers: { Authorization: `Bearer ${VERCEL_TOKEN}`, "Content-Type": "application/json" },
    body: body && JSON.stringify(body),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`Vercel ${method} ${path}: ${res.status} ${text.slice(0, 500)}`);
  return text ? JSON.parse(text) : null;
}

const hoursAgo = (h) => new Date(Date.now() - h * 3600_000).toISOString();

/** An observability query's totals per group (the summary over the whole range), or with `hourly` its rows per hour
 *  (each with its `timestamp`; the range must be short enough to be asked in hours) */
async function query(metric, { aggregation = "sum", filter, groupBy = [], from, to = new Date().toISOString(), limit = 500, hourly = false }) {
  // Vercel refuses a query that could return more than 250,000 rows (time buckets × limit), as the 30 days of
  // firewall hits in hours (720 × 500) do. Longer ranges are asked in days: only the summary is read, and it's the
  // same, but for the range being widened to whole days.
  const hours = (Date.parse(to) - Date.parse(from)) / 3600_000;
  const json = await vercel("POST", "/v2/observability/query", {
    metric,
    aggregation,
    scope: { type: "project", ownerId: TEAM, projectIds: [PROJECT] },
    startTime: from,
    endTime: to,
    granularity: hours * limit <= 250_000 ? { hours: 1 } : { days: 1 },
    ...(filter && { filter }),
    ...(groupBy.length && { groupBy }),
    limit,
  });
  if (hourly && hours * limit > 250_000) throw new Error(`${metric}: ${Math.round(hours)} hours can't be asked hour by hour`);
  const rows = (hourly ? (json.result ?? json).data : (json.result ?? json).summary) ?? [];
  const valueKey = (row) => Object.keys(row).find((k) => k.startsWith("vercel_"));
  return rows.map((row) => ({ ...row, value: Number(row[valueKey(row)] ?? 0) }));
}

/** The most of an hourly count ({ hour's time in ms → count }) in any WINDOW_HOURS hours in a row, and the hour they start */
function busiest(byHour) {
  let best = { value: 0, from: null };
  for (const start of byHour.keys()) {
    let value = 0;
    for (const [hour, n] of byHour) if (hour >= start && hour < start + WINDOW_HOURS * 3600_000) value += n;
    if (value > best.value) best = { value, from: start };
  }
  return best;
}
const addHour = (byHour, row) => {
  const hour = Date.parse(row.timestamp);
  byHour.set(hour, (byHour.get(hour) ?? 0) + row.value);
};

/** Page requests, uncached ones (`misses`; `peak`: the most in WINDOW_HOURS in a row) and beacons per network over the
 *  last `hours`, and page requests and uncached ones over the last SWEEP_HOURS (`day`), not counting verified bots */
async function networks(hours) {
  const from = hoursAgo(hours);
  const since = Date.now() - hours * 3600_000;
  const pages = await query("vercel.request.count", {
    filter: "bot_name eq '' and startswith(route, '/[lang]')",
    groupBy: ["asn_id", "asn", "cache_result"],
    from: hoursAgo(Math.max(hours, SWEEP_HOURS)),
    hourly: true,
  });
  const beacons = await query("vercel.request.count", { filter: "endswith(route, '/view')", groupBy: ["asn_id"], from });
  const byAsn = new Map();
  const get = (id, name = "") => {
    if (!byAsn.has(id)) byAsn.set(id, { asn: id, name, pages: 0, misses: 0, beacons: 0, day: { pages: 0, misses: 0 }, missesByHour: new Map() });
    const n = byAsn.get(id);
    if (name && !n.name) n.name = name;
    return n;
  };
  for (const row of pages) {
    if (!row.asn_id) continue;
    const n = get(row.asn_id, row.asn_name);
    const hour = Date.parse(row.timestamp);
    const miss = row.cache_result === "MISS";
    if (hour >= Date.now() - SWEEP_HOURS * 3600_000) {
      n.day.pages += row.value;
      if (miss) n.day.misses += row.value;
    }
    // From the hour the range starts in (its whole hour, as the query gives it)
    if (hour < Math.floor(since / 3600_000) * 3600_000) continue;
    n.pages += row.value;
    if (miss) {
      n.misses += row.value;
      addHour(n.missesByHour, row);
    }
  }
  for (const row of beacons) if (row.asn_id) get(row.asn_id).beacons += row.value;
  return [...byAsn.values()].map(({ missesByHour, ...n }) => ({ ...n, peak: busiest(missesByHour).value })).sort((a, b) => b.misses - a.misses);
}

/** Going through the site page by page: nearly all of a day's page loads uncached (SWEEP_*) */
const sweeping = ({ pages, misses }) => misses >= SWEEP_MIN_MISSES && misses >= pages * SWEEP_MIN_SHARE;
const share = ({ pages, misses }) => `${Math.round((100 * misses) / Math.max(pages, 1))}%`;

const describe = (n) =>
  `AS${n.asn} ${n.name || "(no name)"}: ${n.misses} uncached${n.peak < n.misses ? ` (${n.peak} in its busiest ${WINDOW_HOURS} hours)` : ""} of ${n.pages} page requests, ${n.beacons} beacons`;

async function firewallRules() {
  const config = await vercel("GET", `/v1/security/firewall/config/active?projectId=${PROJECT}`);
  return config?.rules ?? [];
}

async function patchFirewall(change) {
  if (DRY) return console.log(`[dry run] firewall ${change.action}`, JSON.stringify(change.value ?? change.id));
  await vercel("PATCH", `/v1/security/firewall/config?projectId=${PROJECT}`, change);
}

const isAsnGroup = (group) => group.conditions.length === 1 && group.conditions[0].type === "geo_as_number";

/** The networks a rule names (in its one group of AS numbers) */
const ruleAsns = (rule) => [rule?.conditionGroup.find(isAsnGroup)?.conditions[0].value ?? []].flat().map(String);

/** Makes a rule (the scraper rule: challenge; the deny rule: deny) stop exactly these networks. Its other condition
 * groups (added by hand, e.g. a user agent pattern: the groups are alternatives) are kept; without networks or other
 * groups the rule is removed. */
async function setNetworkRule(rules, name, action, asns) {
  const rule = rules.find((r) => r.name === name);
  const others = (rule?.conditionGroup ?? []).filter((g) => !isAsnGroup(g));
  const byNumber = (a, b) => a - b;
  const want = [...asns].map(String).sort(byNumber);
  if (rule?.active && rule.action?.mitigate?.action === action && JSON.stringify(ruleAsns(rule).sort(byNumber)) === JSON.stringify(want)) return;
  if (!want.length && !others.length) return rule && patchFirewall({ action: "rules.remove", id: rule.id, value: null });
  const value = {
    name,
    description:
      name === DENY_RULE
        ? "Kept by pipeline/tools/traffic-watch.mjs: challenged networks that kept solving the challenge; close a network's issue to let it in"
        : "Kept by pipeline/tools/traffic-watch.mjs from the open scraper-network issues; close an issue to let its network in",
    active: true,
    conditionGroup: [...(want.length ? [{ conditions: [{ type: "geo_as_number", op: "inc", value: want }] }] : []), ...others],
    action: { mitigate: { action } },
  };
  await patchFirewall(rule ? { action: "rules.update", id: rule.id, value } : { action: "rules.insert", id: null, value });
}

// ---- GitHub ----

async function github(method, path, body) {
  const res = await fetch(`https://api.github.com/repos/${REPO}${path}`, {
    method,
    headers: { Authorization: `Bearer ${GITHUB_TOKEN}`, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" },
    body: body && JSON.stringify(body),
  });
  if (method === "POST" && path === "/labels" && res.status === 422) return null; // already there
  if (!res.ok) throw new Error(`GitHub ${method} ${path}: ${res.status} ${(await res.text()).slice(0, 300)}`);
  return res.json();
}

/**
 * The hours this run looks back: to when the last successful run started (it saw up to then; a quarter hour more for
 * data still arriving then), at least WINDOW_HOURS, at most MAX_HOURS. Without GitHub (a dry run by hand): WINDOW_HOURS.
 */
async function lookBack() {
  if (!GITHUB_TOKEN || !REPO) return WINDOW_HOURS;
  const { workflow_runs: runs } = await github("GET", "/actions/workflows/traffic-watch.yml/runs?status=success&per_page=10");
  const last = runs.find((r) => String(r.id) !== process.env.GITHUB_RUN_ID);
  if (!last) return WINDOW_HOURS;
  const hours = Math.ceil((Date.now() - Date.parse(last.run_started_at)) / 3600_000 + 0.25);
  return Math.min(MAX_HOURS, Math.max(WINDOW_HOURS, hours));
}

async function issues(label, state = "all") {
  if (!GITHUB_TOKEN || !REPO) return [];
  const list = await github("GET", `/issues?labels=${label}&state=${state}&per_page=100`);
  return list.filter((i) => !i.pull_request);
}

const asnOf = (issue) => issue.title.match(/\bAS(\d+)\b/)?.[1];
const hasLabel = (issue, name) => issue.labels.some((l) => (l.name ?? l) === name);

async function openIssue(title, body, labels) {
  if (DRY) return console.log(`[dry run] issue: ${title}\n${body}\n`);
  for (const name of labels) await github("POST", "/labels", { name });
  await github("POST", "/issues", { title, body, labels });
}

async function commentIssue(issue, comment, labels = []) {
  if (DRY) return console.log(`[dry run] comment on #${issue.number}${labels.length ? ` (+ ${labels.join(", ")})` : ""}: ${comment}`);
  await github("POST", `/issues/${issue.number}/comments`, { body: comment });
  for (const name of labels) await github("POST", "/labels", { name });
  if (labels.length) await github("POST", `/issues/${issue.number}/labels`, { labels });
}

async function closeIssue(issue, comment) {
  if (DRY) return console.log(`[dry run] close #${issue.number}: ${comment}`);
  await github("POST", `/issues/${issue.number}/comments`, { body: comment });
  await github("PATCH", `/issues/${issue.number}`, { state: "closed", state_reason: "completed" });
}

// ---- The run ----

const HOURS = await lookBack();
console.log(`Looking at the last ${HOURS} hours (since the last run), judged by the busiest ${WINDOW_HOURS} in a row`);
const rules = await firewallRules();
const all = await issues(LABEL.scraper);
const open = all.filter((i) => i.state === "open");
const challenged = new Set(open.map(asnOf).filter(Boolean));
const allowed = new Set(all.filter((i) => hasLabel(i, LABEL.allowed)).map(asnOf).filter(Boolean));
// Never denied, only challenged: big consumer providers, where people share the network with the scraper
const challengeOnly = new Set(open.filter((i) => hasLabel(i, LABEL.challengeOnly)).map(asnOf).filter(Boolean));
// Denied: the networks in the deny rule whose issue is still open
const denyRule = rules.find((r) => r.name === DENY_RULE);
const denied = new Set(ruleAsns(denyRule).filter((asn) => challenged.has(asn) && !challengeOnly.has(asn)));
// Networks other rules already stop (the scraper and deny rules are rebuilt from the issues, so they don't count)
const elsewhere = new Set(
  rules
    .filter((r) => r.active && r.name !== SCRAPER_RULE && r.name !== DENY_RULE)
    .flatMap((r) => r.conditionGroup.flatMap((g) => g.conditions))
    .filter((c) => c.type === "geo_as_number" && !c.neg)
    .flatMap((c) => [c.value].flat().map(String)),
);

// New scraper networks
const seen = await networks(HOURS);
for (const n of seen.slice(0, 15)) console.log(describe(n));
// Uncached pages by the hundred with no beacons (a scraper that doesn't run the script), or a sweep (one that does)
const scraping = (n) => n.peak >= MIN_MISSES && n.beacons <= n.pages * MAX_BEACON_RATIO;
const flagged = seen.filter(
  (n) =>
    (scraping(n) || sweeping(n.day)) &&
    !NEVER.has(n.asn) &&
    !allowed.has(n.asn) &&
    !challenged.has(n.asn) &&
    !elsewhere.has(n.asn),
);
// By hand: --challenge <AS number> (e.g. to move a network from a rule of its own to this one)
const byHand = option("--challenge")?.replace(/^AS/i, "");
if (byHand && !challenged.has(byHand) && !flagged.some((n) => n.asn === byHand)) {
  flagged.push({ ...(seen.find((n) => n.asn === byHand) ?? { asn: byHand, name: "", pages: 0, misses: 0, peak: 0, beacons: 0, day: { pages: 0, misses: 0 } }), byHand: true });
}
for (const n of flagged) {
  console.log(`Flagged: ${describe(n)}`);
  challenged.add(n.asn);
  await openIssue(
    `Scraper network AS${n.asn} (${n.name || "no name"}) challenged`,
    [
      n.byHand
        ? `Added by hand (\`--challenge AS${n.asn}\`). In the last ${HOURS} hours it made ${n.pages} page requests, ${n.misses} of them uncached, and sent ${n.beacons} analytics beacons.`
        : !scraping(n)
        ? `In the last ${SWEEP_HOURS} hours, AS${n.asn} (${n.name || "no name"}) made **${n.day.pages}** page requests, **${n.day.misses}** of them uncached (**${share(n.day)}**; people land on the pages others read, so only 3–6% of the Norwegian ISPs' are): it's going through the site page by page, a scraper that runs the site's script (it sent ${n.beacons} beacons in the last ${HOURS} hours).`
        : `In the last ${HOURS} hours, AS${n.asn} (${n.name || "no name"}) made **${n.pages}** page requests, **${n.misses}** of them uncached (each an ISR write${n.peak < n.misses ? `; **${n.peak}** in its busiest ${WINDOW_HOURS} hours` : ""}), and sent **${n.beacons}** analytics beacons: its visitors don't run the site's script, so it's a scraper, not people.`,
      `It's now in the firewall rule "${SCRAPER_RULE}" (Challenge); if it keeps solving the challenge, or goes on sweeping a day later, it's moved to "${DENY_RULE}" (Deny). It's let in again after ${QUIET_DAYS} days without a request.`,
      [
        `- **Not a scraper?** Add the label \`${LABEL.allowed}\` and close this issue: the next run takes it out of the rule and won't flag it again.`,
        `- **A big consumer provider**, with people on it as well? Add the label \`${LABEL.challengeOnly}\`: it stays challenged and is never denied.`,
        `- Close it without the label to let it in now; it's flagged again if it comes back the same way.`,
      ].join("\n"),
      "_Opened by pipeline/traffic-watch.mjs._",
    ].join("\n\n"),
    [LABEL.scraper],
  );
}

// Challenged networks that get past the challenge: denied. A failed query leaves them challenged until the next run.
const ruleId = rules.find((r) => r.name === SCRAPER_RULE)?.id;
if (ruleId) {
  let solved = [];
  try {
    solved = await query("vercel.firewall_action.count", {
      filter: `waf_rule_id eq '${ruleId}' and waf_action eq 'challenge-solved'`,
      groupBy: ["asn_id"],
      from: hoursAgo(HOURS),
      hourly: true,
    });
  } catch (error) {
    console.warn(`Couldn't read the challenges solved, so no network is denied this run: ${error.message}`);
  }
  const solvedByAsn = new Map();
  for (const row of solved) {
    const asn = String(row.asn_id ?? "");
    if (!asn) continue;
    if (!solvedByAsn.has(asn)) solvedByAsn.set(asn, new Map());
    addHour(solvedByAsn.get(asn), row);
  }
  for (const [asn, byHour] of solvedByAsn) {
    const peak = busiest(byHour);
    const issue = open.find((i) => asnOf(i) === asn);
    if (peak.value < MIN_SOLVED || !issue || denied.has(asn) || challengeOnly.has(asn) || NEVER.has(asn)) continue;
    const n = seen.find((s) => s.asn === asn);
    console.log(`Denied: AS${asn} solved ${peak.value} challenges in ${WINDOW_HOURS} hours`);
    denied.add(asn);
    await commentIssue(
      issue,
      [
        `AS${asn} gets past the challenge: its visitors solved it **${peak.value}** times in ${WINDOW_HOURS} hours (from ${new Date(peak.from).toISOString().slice(0, 13)}:00 UTC)${n ? `, and it made ${n.pages} page requests in the last ${HOURS} hours, ${n.misses} of them uncached` : ""}. A browser starting afresh for each page, not people, so it's now in the firewall rule "${DENY_RULE}" (Deny).`,
        `Close this issue to let it in again; it's flagged and challenged again if it comes back the same way.`,
        "_pipeline/tools/traffic-watch.mjs_",
      ].join("\n\n"),
      [LABEL.denied],
    );
  }
}

// Challenged networks still sweeping a whole SWEEP_HOURS after their issue was opened: the challenge isn't stopping them
// (their headless browsers solve it), so they're denied. One that can't solve it stops sweeping and stays challenged.
for (const issue of open) {
  const asn = asnOf(issue);
  const n = asn && seen.find((s) => s.asn === asn);
  if (!n || denied.has(asn) || challengeOnly.has(asn) || NEVER.has(asn) || Date.now() - Date.parse(issue.created_at) < SWEEP_HOURS * 3600_000 || !sweeping(n.day)) continue;
  console.log(`Denied: AS${asn} still sweeping while challenged (${n.day.misses} of ${n.day.pages} page requests uncached in ${SWEEP_HOURS} hours)`);
  denied.add(asn);
  await commentIssue(
    issue,
    [
      `AS${asn} goes on through the site while challenged: in the last ${SWEEP_HOURS} hours it made ${n.day.pages} page requests, ${n.day.misses} of them uncached (${share(n.day)}). The challenge isn't stopping it, so it's now in the firewall rule "${DENY_RULE}" (Deny).`,
      `Close this issue to let it in again; it's flagged and challenged again if it comes back the same way.`,
      "_pipeline/tools/traffic-watch.mjs_",
    ].join("\n\n"),
    [LABEL.denied],
  );
}

// Networks quiet for long enough. Only asked once an open issue is QUIET_DAYS old: the month of firewall hits is a heavy
// query, and Vercel times out on it now and then (408 query_timeout, Dec 2026). Then the networks wait for the next
// run, and this one still keeps the rules and checks for an ISR spike.
const ruleIds = [ruleId, denyRule?.id].filter(Boolean);
const ageInDays = (issue) => (Date.now() - Date.parse(issue.created_at)) / 86400_000;
const due = open.filter((issue) => asnOf(issue) && ageInDays(issue) >= QUIET_DAYS);
if (ruleIds.length && due.length) {
  let hits = null;
  try {
    hits = await query("vercel.firewall_action.count", {
      filter: ruleIds.map((id) => `waf_rule_id eq '${id}'`).join(" or "),
      groupBy: ["asn_id"],
      from: hoursAgo(QUIET_DAYS * 24),
    });
  } catch (error) {
    console.warn(`Couldn't read the firewall hits of ${QUIET_DAYS} days, so no network is let go this run: ${error.message}`);
  }
  const active = new Set((hits ?? []).filter((h) => h.value > 0).map((h) => String(h.asn_id)));
  for (const issue of hits ? due : []) {
    const asn = asnOf(issue);
    if (active.has(asn)) continue;
    console.log(`Quiet for ${QUIET_DAYS} days: AS${asn}`);
    const rule = denied.has(asn) ? DENY_RULE : SCRAPER_RULE;
    challenged.delete(asn);
    denied.delete(asn);
    await closeIssue(issue, `No requests from AS${asn} in ${QUIET_DAYS} days: taken out of "${rule}".`);
  }
}

// Each network in one of the two rules: denied ones out of the challenge
await setNetworkRule(rules, DENY_RULE, "deny", denied);
await setNetworkRule(rules, SCRAPER_RULE, "challenge", [...challenged].filter((asn) => !denied.has(asn)));

// The per-IP rate limit
const rateRule = rules.find((r) => r.name === RATE_RULE);
if (!rateRule) {
  try {
    await patchFirewall({ action: "rules.insert", id: null, value: RATE_RULE_VALUE });
  } catch (error) {
    // The rest of the run still goes ahead
    console.error(`Couldn't add "${RATE_RULE}": ${error.message}`);
    process.exitCode = 1;
  }
}

// ISR write spike: the busiest WINDOW_HOURS in a row since the last run, against the week before them
const isrByHour = new Map();
for (const row of await query("vercel.isr_operation.write_units", { from: hoursAgo(HOURS), hourly: true })) addHour(isrByHour, row);
const recent = busiest(isrByHour);
const [week] = await query("vercel.isr_operation.write_units", { from: hoursAgo(7 * 24 + HOURS), to: hoursAgo(HOURS) });
const usual = ((week?.value ?? 0) / (7 * 24)) * WINDOW_HOURS;
const span = recent.from === null ? "" : ` (${new Date(recent.from).toISOString().slice(0, 13)}:00 UTC on)`;
console.log(`ISR writes: ${recent.value} in the busiest ${WINDOW_HOURS} hours of the last ${HOURS}${span}, ${Math.round(usual)} usual`);
// One issue at a time: while it's open, later runs stay quiet (close it once it's dealt with)
if (recent.value >= SPIKE_MIN_UNITS && recent.value >= usual * SPIKE_FACTOR && !(await issues(LABEL.spike, "open")).length) {
  const body = [
    `ISR write units in the busiest ${WINDOW_HOURS} hours of the last ${HOURS}${span}: **${recent.value}**, against **${Math.round(usual)}** for as many hours over the week before.`,
    "Networks with the most uncached page requests (and their beacons; few beacons means a scraper, many means people):",
    seen
      .slice(0, 10)
      .map((n) => `- ${describe(n)}`)
      .join("\n"),
    "_Opened by pipeline/traffic-watch.mjs._",
  ].join("\n\n");
  await openIssue("ISR writes far above usual", body, [LABEL.spike]);
}
