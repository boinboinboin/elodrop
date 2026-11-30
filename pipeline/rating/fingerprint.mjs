// Hashes of what a rebuild depends on, so the nightly workflow does only the work that's needed:
// nothing when nothing new was fetched, just the tournament draws when only they changed, or a full
// rebuild. Usage: node rating/fingerprint.mjs → "results=<hash>", "draws=<hash>" and "eliteserien=<hash>" lines.
//
// results: the fetched results (tournaments, team matches, the matches played so far in
// tournaments being played, from their draws: cup2000-results.mjs, and Profixio's tournaments of
// 2007-2014: fetch-profixio.mjs), the official ranking, the
// player register, clubs and birth years, and the pipeline itself (code, corrections, rosters).
// draws: the tournament draws from Cup2000 (data/upcoming/raw) and the ranking lists they're seeded
// by (data/ranking/seeding/<version>, upcoming.mjs).
// eliteserien: the Eliteserien ties (its groups in data/league) and the Eliteserien scripts, team lists and the
// rating model they use: the Eliteserien steps (strengths and forecast, the 10-match test, the seasons in review)
// run only when these changed, not with every other result.
// Fields that only record when something was fetched (fetchedAt, generatedAt) are left out, so
// fetching the same data again gives the same hash.
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { provisionalTournaments } from "../draws/cup2000-results.mjs";
import { PIPELINE as DIR } from "../paths.mjs";

const DATA = `${DIR}data`;
const TIMESTAMPS = new Set(["fetchedAt", "generatedAt"]);

const files = (dir, filter) => (existsSync(dir) ? readdirSync(dir).filter(filter).sort().map((f) => `${dir}/${f}`) : []);
const json = (dir) => files(`${DATA}/${dir}`, (f) => f.endsWith(".json"));
const withoutTimestamps = (key, value) => (TIMESTAMPS.has(key) ? undefined : value);
// The pipeline's own files (scripts, the hand-kept lists in inputs/, the rosters in eliteserien/rosters/), in
// every subfolder but the generated ones, whose relative path (fetch/portalen.mjs) passes `filter`
const GENERATED = /^(data|export|test-runs|node_modules)\//;
const code = (filter) =>
  readdirSync(DIR, { recursive: true })
    .filter((f) => !GENERATED.test(f) && filter(f) && statSync(`${DIR}${f}`).isFile())
    .sort()
    .map((f) => `${DIR}${f}`);

function fingerprint(dataFiles, codeFiles = [], extra = null) {
  const hash = createHash("sha256");
  if (extra) hash.update(JSON.stringify(extra));
  for (const file of dataFiles) hash.update(file.slice(DIR.length)).update(JSON.stringify(JSON.parse(readFileSync(file, "utf8")), withoutTimestamps));
  for (const file of codeFiles) hash.update(file.slice(DIR.length)).update(readFileSync(file));
  return hash.digest("hex");
}

const results = fingerprint(
  [...json("portalen"), ...json("profixio"), ...json("league"), ...json("ranking"), ...["players.json", "clubs.json", "birth-years.json", "tournaments.json"].map((f) => `${DATA}/${f}`).filter(existsSync)],
  code((f) => /\.(mjs|txt)$/.test(f)),
  provisionalTournaments(),
);
const draws = fingerprint([...json("upcoming/raw"), ...files(`${DATA}/ranking/seeding`, () => true).flatMap((dir) => files(dir, (f) => f.endsWith(".json")))]);
const eliteserien = fingerprint(
  json("league").filter((f) => /^eliteserien \d{4}\//i.test(JSON.parse(readFileSync(f, "utf8")).division ?? "")),
  code((f) => /^eliteserien\/.*\.(mjs|txt)$|^rating\/(rules|rate)\.mjs$/.test(f)),
);
console.log(`results=${results}\ndraws=${draws}\neliteserien=${eliteserien}`);
