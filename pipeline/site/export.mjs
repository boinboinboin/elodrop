// Export the generated data for the website: web-ready JSON files in export/, each small enough
// for the site's data cache (at most 2 MB), uploaded to the data bucket by the pipeline workflow.
// Usage: node site/export.mjs   (after rate.mjs, gender-gap.mjs, eliteserien*.mjs, team-matches.mjs and upcoming.mjs)
//
// export/
//   meta.json                     generatedAt (ratings), updatedAt (this export), pool labels,
//                                 Eliteserien seasons, tournament links, players and matches rated
//   rankings/<pool>.json          ranked (active) players, best first; the juniors (U19, born in bornFrom or
//                                 later) marked u19: true, as in the inactive and combined lists
//   rankings/<pool>-inactive.json players not ranked (no match in the last 12 months; not players of
//                                 the other gender, see rules.mjs rankedIn)
//   clubs.json                    strongest clubs per pool and how club strength is calculated
//   rankings/combined-<men|women>.json  the combined rankings: singles, doubles and mixed doubles
//                                 together, players ranked in all three, best first
//   club-history/<NBF id>.json    a club's strength and rank per week
//   players/<id>.json             one player (with their birth year, and noindex: true if too young for search engines): per pool their rating, weekly history (with the
//                                 number of ranked players each week) and match log, with only the
//                                 RECENT_MATCHES newest matches (`all`) and how many there are (`count`),
//                                 and their rivals over all disciplines, in singles and in doubles, and
//                                 the badges they have earned (achievements.mjs)
//                                 A merged player's other id (same-players.txt) is { id, mergedInto }: the site sends
//                                 its page to the id kept.
//   matches/<id>.json             one player's every match per pool, newest first (for "show all"
//                                 and head to head)
//   achievements.json             per badge: how many players have earned it (out of `players`, everyone with a
//                                 rating), how many times, and the newest awards (achievements.mjs)
//   search-index.json             [id, name, club, ranked, matches, lastPlayed, noindex] for the name search (and the sitemap)
//   upsets/index.json             years, and the newest week's upsets
//   upsets/<year>.json            that year's weeks and their biggest upsets
//   eliteserien.json, eliteserien-<season>.json, eliteserien-ten-matches.json
//   team-matches/index.json       seasons with their divisions and weeks, and the newest week's team matches (team-matches.mjs)
//   team-matches/weeks/<Monday>.json  that week's team matches
//   team-matches/<matchId>.json   one team match with its individual matches
//   team-matches/divisions/<season>/<slug>.json  one division: its groups' team matches, standings and power rankings
//   team-matches/clubs.json       each club's next fixtures and last results this season (team-matches.mjs)
//   tournaments/index.json        tournaments with a draw, and the predictions' evaluation
//   tournaments/<Cup2000 id>.json
//   tournaments/drawn.json        who is drawn in a tournament not over yet, by player
//   gender-gap.json               how women's ratings compare with men's (gender-gap.mjs)
//   ranking-comparison.json       how the ratings predict against the official ranking (tools/compare-ranking.mjs, weekly)
//   elostonk/players.json, elostonk/rounds/<Friday>.json  the EloStonk game's players and points (elostonk.mjs)
//   year/<year>-<hash>.json, year/<year>-waiting.json  the year in review's story (under a name hashed with a secret,
//                                 left out of the manifest: storyPath) and the tournaments it still waits for
//                                 (year-story.mjs; kept in data/year-story)
//   manifest.json                 every file with its size and hash (written last)
//
// Players who have asked to be hidden (the HIDDEN_PLAYERS secret: hidden-players.mjs) are in none of them.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { achievements, achievementStats } from "./achievements.mjs";
import { osloToday, stonkFiles } from "./elostonk.mjs";
import { hiddenPlayers, redactClubHistory, redactor } from "./hidden-players.mjs";
import { DRAW_PAGES_FROM } from "../draws/cup2000-results.mjs";
import { rankedIn } from "../rating/rules.mjs";
import { fillFromMerged, mergedIds } from "../rating/same-players.mjs";
import { PIPELINE as DIR } from "../paths.mjs";

const DATA = `${DIR}data`;
const OUT = `${DIR}export`;
const MAX_BYTES = 2 * 1024 * 1024;

const POOLS = {
  men: "Men's singles",
  women: "Women's singles",
  mensDoubles: "Men's doubles",
  womensDoubles: "Women's doubles",
  mixedDoubles: "Mixed doubles",
};
// A player's pools in page order: their own gender's disciplines first
const POOL_ORDER = {
  M: ["men", "mensDoubles", "mixedDoubles", "women", "womensDoubles"],
  K: ["women", "womensDoubles", "mixedDoubles", "men", "mensDoubles"],
};

const read = (file) => JSON.parse(readFileSync(`${DATA}/${file}`, "utf8"));
const manifest = [];
// Players who have asked to be hidden: out of the ratings here, before any list or page is made of them, and out of
// everything else as it's written (hidden-players.mjs)
const hidden = hiddenPlayers();
const ratings = read("ratings.json");
const hiddenNames = new Set();
for (const [pool, players] of Object.entries(ratings.pools)) {
  for (const p of players) if (hidden.has(p.id)) hiddenNames.add(p.name);
  ratings.pools[pool] = players.filter((p) => !hidden.has(p.id));
}
const { redact, leftover } = redactor(hidden, hiddenNames);
/** `unlisted`: left out of the manifest (which is public), for a file whose name must stay unknown */
function write(path, value, { unlisted = false } = {}) {
  const cleaned = hidden.size ? redact(value) : value;
  if (hidden.size && leftover(cleaned)) throw new Error(`${path} still has a hidden player, in a shape hidden-players.mjs doesn't know`);
  const body = JSON.stringify(cleaned);
  const bytes = Buffer.byteLength(body);
  if (bytes > MAX_BYTES) throw new Error(`${path} is ${(bytes / 1e6).toFixed(2)} MB, over the 2 MB limit`);
  const file = `${OUT}/${path}`;
  mkdirSync(file.slice(0, file.lastIndexOf("/")), { recursive: true });
  writeFileSync(file, body);
  if (!unlisted) manifest.push({ path, bytes, hash: createHash("sha1").update(body).digest("hex").slice(0, 16) });
}

/**
 * The year in review's story under a name only the pipeline and the site can work out: the data bucket is public and
 * so is this code, so year/2026.json could be read before the story opens. The name ends in a hash of the year and
 * REVALIDATE_SECRET (which the site has too: web/data/yearInReview.ts, storyPath). Without the secret: the plain name
 * locally, and in GitHub Actions no story at all (never under a name anyone can guess).
 */
function storyPath(year) {
  const secret = process.env.REVALIDATE_SECRET;
  if (secret) return `year/${year}-${createHash("sha256").update(`year-story:${year}:${secret}`).digest("hex").slice(0, 32)}.json`;
  return process.env.GITHUB_ACTIONS ? null : `year/${year}.json`;
}

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });

const generatedAt = ratings.generatedAt;

const optional = (file) => (existsSync(`${DATA}/${file}`) ? read(file) : {});
// From the players' profiles on badmintonportalen (fetch-birth-years.mjs); null if not shown. A merged
// player's is the id kept's, else their other ids'
const birthYears = fillFromMerged(optional("birth-years.json"));
// The rankings mark the juniors (U19: born in the season's bornFrom or later: rate.mjs), u19: true, for the rankings'
// "U19 only" switch
const bornFrom = ratings.bornFrom ?? null;
const markU19 = (players) => (bornFrom === null ? players : players.map((p) => (birthYears[p.id] >= bornFrom ? { ...p, u19: true } : p)));

// Rankings and clubs
for (const [pool, players] of Object.entries(ratings.pools)) {
  write(`rankings/${pool}.json`, { generatedAt, pool, bornFrom, players: markU19(players.filter((p) => p.rank !== null)) });
  // Inactive: not ranked though of the pool's gender (women in men's singles are in neither list)
  write(`rankings/${pool}-inactive.json`, { generatedAt, pool, players: markU19(players.filter((p) => p.rank === null && rankedIn(pool, p.gender))) });
}
write("clubs.json", { generatedAt, clubs: ratings.clubs, clubStrength: ratings.clubStrength });
// Combined rankings (singles, doubles and mixed doubles together: rate.mjs), men and women
const combined = existsSync(`${DATA}/combined.json`) ? read("combined.json") : null;
for (const [gender, name] of [["M", "men"], ["K", "women"]]) {
  if (!combined) break;
  write(`rankings/combined-${name}.json`, { generatedAt, gender, bornFrom, players: markU19(combined.senior[gender].filter((p) => !hidden.has(p.id))) });
}
for (const f of readdirSync(`${DATA}/club-history`)) write(`club-history/${f}`, redactClubHistory(read(`club-history/${f}`), hidden));

// Players: each pool's rating with its history (and the number ranked each week) and match log
const rankCounts = read("rank-counts.json");
const WEEK_MS = 7 * 86_400_000;
function withRankCounts(history, pool, gender) {
  if (!history?.ranks?.length) return history ?? null;
  let counts = rankCounts.pools[pool] ?? [];
  if (pool === "mixedDoubles") counts = counts[gender] ?? [];
  const offset = Math.round((Date.parse(history.from) - Date.parse(rankCounts.from ?? history.from)) / WEEK_MS);
  return { ...history, rankCounts: counts.slice(offset, offset + history.ranks.length) };
}
const byPlayer = new Map(); // id -> { pool: rating entry }
for (const [pool, players] of Object.entries(ratings.pools)) {
  for (const p of players) {
    if (!byPlayer.has(p.id)) byPlayer.set(p.id, {});
    byPlayer.get(p.id)[pool] = p;
  }
}
// Young players aren't shown to search engines: those who turn 15 or younger this year (by birth year only, so no
// one under 15 is listed). Their file says noindex (the page asks search engines to leave it out) and the search
// index marks them (the sitemap leaves them out). Their files change on 1 January the year they turn 16, so their
// pages are built again then. Players without a birth year (64 in November 2026) are shown.
const NOINDEX_AGE = 15;
const thisYear = +osloToday().slice(0, 4);
const tooYoung = (id) => birthYears[id] != null && thisYear - birthYears[id] <= NOINDEX_AGE;
// A player page shows this many matches per pool; the rest are loaded when asked for
const RECENT_MATCHES = 20;
// The badges each player has earned, newest first (achievements.mjs)
const awards = achievements();
for (const id of hidden) awards.delete(id);
// Tournaments with a draw, and their pages: badmintonportalen tournament id -> Cup2000 id. Earlier seasons' draws
// before DRAW_PAGES_FROM are kept for analysis only (data/upcoming), without pages or links
const drawsIndex = optional("upcoming.json");
const tournaments = drawsIndex.tournaments ? { ...drawsIndex, tournaments: drawsIndex.tournaments.filter((t) => !t.startDate || t.startDate >= DRAW_PAGES_FROM) } : drawsIndex;
const tournamentLinks = new Map((tournaments.tournaments ?? []).filter((t) => t.portalenId).map((t) => [String(t.portalenId), t.cup2000Id]));
/**
 * The tournament pages a player's matches and badges link to: only their own tournaments, so a tournament page added
 * changes only its players' files (and only their pages are built again), not every player's
 */
function playerTournamentLinks(matches, playerAwards) {
  const links = {};
  const add = (id) => {
    if (id != null && tournamentLinks.has(String(id))) links[id] = tournamentLinks.get(String(id));
  };
  for (const pool of Object.keys(POOLS)) for (const m of matches[pool]?.all ?? []) add(m.key?.match(/^T(\d+)/)?.[1]);
  for (const a of playerAwards) add(a.tournamentId);
  return Object.fromEntries(Object.entries(links).sort(([a], [b]) => a - b));
}
/**
 * A player's match lists as the site has them: without EloStonk's marks (upset, sure), which only it reads (from
 * data/matches). Adding them to the site's files would change every player's files at once, and refresh every page.
 */
const withoutStonkMarks = (lists) =>
  Object.fromEntries(Object.entries(lists).map(([key, list]) => [key, Array.isArray(list) ? list.map(({ upset: _, sure: __, ...m }) => m) : list]));

const shownRivals = (rivals) => (rivals ?? []).filter((r) => !hidden.has(r.opponent.id));

for (const [id, entries] of byPlayer) {
  const history = optional(`history/${id}.json`);
  const logs = optional(`matches/${id}.json`);
  const matches = Object.fromEntries(Object.entries(logs).map(([pool, lists]) => [pool, POOLS[pool] && lists ? withoutStonkMarks(lists) : lists]));
  const gender = Object.values(entries)[0].gender ?? "M";
  const pools = {};
  for (const pool of POOL_ORDER[gender] ?? POOL_ORDER.M) {
    const p = entries[pool];
    if (!p) continue;
    const log = matches[pool];
    const matchLog = log ? { ...log, all: log.all.slice(0, RECENT_MATCHES), count: log.all.length } : null;
    pools[pool] = { ...p, label: POOLS[pool], history: withRankCounts(history[pool], pool, p.gender), matchLog };
  }
  const first = Object.values(pools)[0];
  // No generatedAt here: a file whose content hasn't changed isn't uploaded again (R2 counts writes)
  const playerAwards = awards.get(id) ?? [];
  write(`players/${id}.json`, { id, name: first.name, club: first.club, birthYear: birthYears[id] ?? null, ...(tooYoung(id) ? { noindex: true } : {}), rivals: shownRivals(matches.rivals), singlesRivals: shownRivals(matches.singlesRivals), doublesRivals: shownRivals(matches.doublesRivals), achievements: playerAwards, tournamentLinks: playerTournamentLinks(matches, playerAwards), pools });
  write(`matches/${id}.json`, { id, pools: Object.fromEntries(Object.keys(pools).map((pool) => [pool, matches[pool]?.all ?? []])) });
}

// A person with more than one id on badmintonportalen is one player (same-players.txt): their other ids' pages go to
// the id kept
for (const [other, kept] of mergedIds()) if (byPlayer.has(kept) && !byPlayer.has(other)) write(`players/${other}.json`, { id: other, mergedInto: kept });

// The achievements page: per badge how many players have earned it, out of every player with a rating, and the newest
// awards
const named = new Map([...byPlayer].map(([id, entries]) => [id, { name: Object.values(entries)[0].name, club: Object.values(entries)[0].club }]));
write("achievements.json", achievementStats(awards, named));

// Name search: every player once, with whether they are ranked anywhere, their matches, the day
// of their last match (for the sitemap: when their page last changed with a result) and whether
// they're too young for search engines (1: the sitemap leaves them out)
const search = [...byPlayer].map(([id, entries]) => {
  const list = Object.values(entries);
  const lastPlayed = list.map((p) => p.lastPlayed ?? "").sort().at(-1) || null;
  return [id, list[0].name, list[0].club ?? null, list.some((p) => p.rank !== null) ? 1 : 0, list.reduce((s, p) => s + p.matches, 0), lastPlayed, tooYoung(id) ? 1 : 0];
});
write("search-index.json", { generatedAt, players: search });

// Upsets by year
const upsets = optional("upsets.json");
// An upset in a tournament with a page (a draw) links to it: the tournament's Cup2000 id. Only the upsets' files
// change when a tournament gets a page, not every page's
const withTournament = (u) => {
  const cup2000Id = tournamentLinks.get(u.key?.match(/^T(\d+)/)?.[1]);
  return cup2000Id ? { ...u, cup2000Id } : u;
};
for (const w of upsets.weeks ?? []) w.matches = w.matches.map(withTournament);
const years = new Map();
for (const w of upsets.weeks ?? []) {
  const year = w.week.slice(0, 4);
  if (!years.has(year)) years.set(year, []);
  years.get(year).push(w);
}
for (const [year, weeks] of years) write(`upsets/${year}.json`, { year, weeks });
write("upsets/index.json", { generatedAt: upsets.generatedAt ?? generatedAt, years: [...years.keys()], latest: upsets.weeks?.[0] ?? null });

// Eliteserien: this season's strengths, each season in review and the 10-match test
const eliteserienSeasons = readdirSync(DATA)
  .map((f) => f.match(/^eliteserien-(\d{4}-\d{2})\.json$/)?.[1])
  .filter(Boolean)
  .sort()
  .reverse();
// (with the seasons in review, so its page reads no file that changes every run: meta.json)
if (existsSync(`${DATA}/eliteserien.json`)) write("eliteserien.json", { ...read("eliteserien.json"), reviews: eliteserienSeasons });
if (existsSync(`${DATA}/eliteserien-ten-matches.json`)) write("eliteserien-ten-matches.json", read("eliteserien-ten-matches.json"));
for (const season of eliteserienSeasons) write(`eliteserien-${season}.json`, read(`eliteserien-${season}.json`));

// Team matches: the index, each week and each team match
if (existsSync(`${DATA}/team-matches`)) {
  for (const f of readdirSync(`${DATA}/team-matches`, { recursive: true }).filter((f) => f.endsWith(".json"))) write(`team-matches/${f}`, read(`team-matches/${f}`));
}

// Tournaments with a draw
write("tournaments/index.json", tournaments);
// Without each entry's `early` (EloStonk's expectation, upcoming.mjs), which the site doesn't show
const withoutEarly = (t) => ({ ...t, events: t.events.map((e) => ({ ...e, entries: e.entries.map(({ early: _, ...entry }) => entry) })) });
for (const { cup2000Id } of tournaments.tournaments ?? []) write(`tournaments/${cup2000Id}.json`, withoutEarly(read(`upcoming/${cup2000Id}.json`)));
// Tournaments whose draw moved to another Cup2000 tournament (upcoming.mjs dropMovedDraws): old id → new, so
// their old page sends visitors on
write("tournaments/moved.json", optional("upcoming-moved.json"));

// Who is drawn in a tournament not over yet (the same ones as EloStonk's upcoming), for the Following card and the
// account page (web/components/account/useFollowed.ts): by player id, each event they're in, [Cup2000 id, class,
// discipline, chance of winning it (as its event page shows), their group's number (null: none), how many groups the
// event has] (for a link straight to their group; not for a player who withdrew), and the tournaments' [name, first
// day, last day]. Read by the browser straight from the data bucket: no page reads it.
{
  const today = osloToday();
  const drawn = { generatedAt, tournaments: {}, players: {} };
  for (const t of [...(tournaments.tournaments ?? [])].sort((a, b) => (a.startDate ?? "").localeCompare(b.startDate ?? ""))) {
    if (t.cancelled || !t.startDate || (t.endDate ?? t.startDate) < today) continue;
    for (const e of optional(`upcoming/${t.cup2000Id}.json`)?.events ?? []) {
      for (const entry of e.entries) {
        if (entry.withdrew) continue;
        for (const p of entry.players) {
          if (!p.id) continue;
          (drawn.players[p.id] ??= []).push([t.cup2000Id, e.className, e.pool, Math.round(entry.actual.win * 1000) / 1000, entry.group ?? null, e.groups.length]);
          drawn.tournaments[t.cup2000Id] ??= [t.name, t.startDate, t.endDate ?? t.startDate];
        }
      }
    }
  }
  write("tournaments/drawn.json", drawn);
}

if (existsSync(`${DATA}/gender-gap.json`)) write("gender-gap.json", read("gender-gap.json"));
// The years in review (year-story.mjs): every year's, also those out of their window (kept as they were made). The
// waiting list under its own name (the front page's, public); the story under its hidden one (storyPath)
if (existsSync(`${DATA}/year-story`))
  for (const f of readdirSync(`${DATA}/year-story`).filter((f) => f.endsWith(".json"))) {
    const story = f.match(/^(\d{4})\.json$/);
    if (!story) write(`year/${f}`, read(`year-story/${f}`));
    else if (storyPath(story[1])) write(storyPath(story[1]), read(`year-story/${f}`), { unlisted: true });
  }
// The comparison with the official ranking, for How it works (tools/compare-ranking.mjs, weekly)
if (existsSync(`${DATA}/ranking/comparison.json`)) write("ranking-comparison.json", read("ranking/comparison.json"));

// EloStonk: the players who can be picked and their points per round (elostonk.mjs); and the season plan's
// tournaments not over yet (fetch-portalen.mjs: those not saved, by their cached days; a start not known yet is taken
// as the end; not one cancelled, "AVLYST"), for the rounds without play
const ends = optional("cache/tournament-ends.json");
const starts = optional("cache/tournament-starts.json");
const coming = (existsSync(`${DATA}/cache/unsaved-tournaments.json`) ? read("cache/unsaved-tournaments.json") : [])
  .filter((t) => ends[t.id] && !/avlyst/i.test(t.title))
  .map((t) => ({ start: starts[t.id] ?? ends[t.id], end: ends[t.id] }));
for (const { path, value } of stonkFiles({
  byPlayer,
  matchesOf: (id) => optional(`matches/${id}.json`),
  birthYears,
  tournaments: tournaments.tournaments,
  entriesOf: (cup2000Id) => optional(`upcoming/${cup2000Id}.json`),
  fixtures: optional("team-fixtures.json"),
  coming,
}))
  write(path, value);

write("meta.json", {
  generatedAt,
  // When this export was made: the end of the run's fetching, rating and building (the footer's
  // "updated"); only the upload to the data bucket comes after it
  updatedAt: new Date().toISOString(),
  pools: POOLS,
  eliteserien: { current: optional("eliteserien.json").season ?? null, seasons: eliteserienSeasons },
  // badmintonportalen tournament id -> Cup2000 id, for linking matches to tournament pages (the player pages use their
  // own, in players/<id>.json)
  tournamentLinks: Object.fromEntries(tournamentLinks),
  players: byPlayer.size,
  // The matches rated, singles, doubles and mixed (rate.mjs), for the site's numbers on its written pages
  matches: ratings.matches,
  // The seasons (July to June) with rated matches, from the first match's to this one: 2007/08 (Profixio's first
  // tournament with results, January 2008) on
  seasons: (() => {
    const season = (day) => (+day.slice(5, 7) >= 7 ? +day.slice(0, 4) : +day.slice(0, 4) - 1);
    const first = Object.values(ratings.pools).flat().reduce((min, p) => (p.firstPlayed && p.firstPlayed < min ? p.firstPlayed : min), generatedAt);
    return season(generatedAt) - season(first) + 1;
  })(),
});

const total = manifest.reduce((s, f) => s + f.bytes, 0);
writeFileSync(`${OUT}/manifest.json`, JSON.stringify({ generatedAt, files: manifest }));
const biggest = manifest.reduce((a, b) => (b.bytes > a.bytes ? b : a));
console.log(`Exported ${manifest.length} files, ${(total / 1e6).toFixed(0)} MB (largest ${biggest.path}, ${(biggest.bytes / 1e6).toFixed(2)} MB).`);
