// Fetch all tournament results from badmintonportalen.no (NBF), with player ids: singles and doubles
// (MensSingles, WomensSingles, MensDoubles, WomensDoubles, MixedDoubles).
// Usage: node fetch/fetch-portalen.mjs [--refetch] [--dry-run] [--season 2024] [--limit 5] [--check-dates]
//
// Seasons -> tournaments (GetSeasonPlan) -> classes and events (GetTournamentEvents)
// -> matches of each event (SearchTournamentMatches). Doubles sides have two players.
// Writes data/portalen/<tournamentId>.json per tournament. Already-fetched and unfinished
// tournaments are skipped, so it can be stopped and re-run. Failures go to data/portalen-errors.log.
// The end dates of unfinished tournaments are kept in data/cache/tournament-ends.json, so a
// tournament isn't asked about again until its end date has passed (or with --check-dates, weekly,
// in case dates move), and their start dates in data/cache/tournament-starts.json (null if not
// shown), for EloStonk's rounds without play (site/elostonk.mjs). A tournament that ended in the last week without any results yet is asked
// about again each night, as badmintonportalen may get them later (until then its matches are rated
// from its Cup2000 draw, cup2000-results.mjs); after a week it's saved as it is.
// Results can also come late for some events only (a tournament's singles days after its doubles): a
// saved tournament whose analysis (data/upcoming, upcoming.mjs) has events it has no matches for is
// fetched again, every night for 30 days after it ended and then weekly (--check-dates), until it has
// them (cup2000-results.mjs missingResults, recheckDue). Tournaments without a Cup2000 draw have no
// analysis, so they're fetched once as before.
// The seasons' tournaments not saved yet (unfinished, or failed) are listed in data/cache/unsaved-tournaments.json
// ([{ id, title }]), for the year in review's list of tournaments it still waits for (site/year-story.mjs).
import { readdir, readFile, writeFile, mkdir, appendFile } from "node:fs/promises";
import { analysesByPortalen, missingResults, recheckDue } from "../draws/cup2000-results.mjs";
import { call, unescape, text } from "./portalen.mjs";
import { PIPELINE as DIR } from "../paths.mjs";

const OUT = `${DIR}data/portalen`;
const ERRORS = `${DIR}data/portalen-errors.log`;
const ENDS = `${DIR}data/cache/tournament-ends.json`;
const STARTS = `${DIR}data/cache/tournament-starts.json`;
const UNSAVED = `${DIR}data/cache/unsaved-tournaments.json`;
const FIRST_SEASON = 2013; // earliest season on badmintonportalen (2013/2014)
const CONCURRENCY = 2;
const today = new Date().toISOString().slice(0, 10);
const weekAgo = new Date(Date.now() - 7 * 86_400_000).toISOString().slice(0, 10);

// Season ids are "200" + start year, e.g. 2002025 for 2025/2026. Seasons start in July.
const currentSeason = () => {
  const now = new Date();
  return now.getMonth() >= 6 ? now.getFullYear() : now.getFullYear() - 1;
};

async function seasonTournaments(year) {
  const { html } = await call("GetSeasonPlan", {
    seasonid: `200${year}`,
    regionids: null,
    agegroupids: null,
    classids: null,
    strfrom: "",
    strto: "",
    strweekno: "",
    strweekno2: "",
    georegionids: null,
    clubid: "",
    disciplines: null,
    playerid: "",
    birthdate: "",
    age: "",
    points: "",
    gender: "",
    publicseasonplan: true,
    showleague: false,
    selectclientfunction: "SelectTournamentClass1",
    page: 0,
  });
  // <tr class='row' onclick='return SelectTournamentClass1(6971, 26778);' >...<td class='title'>Kolvereid: Liland Køpp</td>
  return [...html.matchAll(/SelectTournamentClass1\((\d+), (\d+)\);[^]*?<td class='title'>(.*?)<\/td>/g)].map(
    ([, tournamentId, classId, title]) => ({ tournamentId: +tournamentId, classId, title: text(title), season: year })
  );
}

const events = (tournamentclassid) =>
  call("GetTournamentEvents", {
    selecteventfunction: "x",
    instance: 1,
    tournamentclassid,
    playerlistselectfunction: "",
    selectclassfunction: "",
    selectopenonly: false,
    clubid: "",
    adminclubid: "",
    selecteddisciplinecode: "",
  });

// "dd.mm.yyyy" -> "yyyy-mm-dd"
const isoDate = (d) => d.split(".").reverse().join("-");

// Tournament info box: <h2>10.01.2025 Frogner RT U13 + Sen*</h2> ... Dato: fre. 10.01.2025 til søn. 12.01.2025
function parseInfo(info) {
  const dates = (info.match(/Dato:.*?<\/tr>/s)?.[0].match(/\d{2}\.\d{2}\.\d{4}/g) ?? []).map(isoDate);
  const name = text(info.match(/<h2>(.*?)<\/h2>/s)?.[1] ?? "").replace(/^\d{2}\.\d{2}\.\d{4}\s*/, "");
  return { name, startDate: dates[0] ?? null, endDate: dates.at(-1) ?? null };
}

// A side's cell: <a href='...VisSpiller/#21260' ...>Jonas Østhassel</a>, Kristiansand<br />
function parseSide(cell) {
  return cell
    .split(/<br\s*\/?>/)
    .filter((p) => p.trim())
    .map((p) => ({
      id: +(p.match(/VisSpiller\/#(\d+)/)?.[1] ?? 0) || null,
      name: text(p.match(/<a[^>]*>(.*?)<\/a>/)?.[1] ?? p.split(",")[0]),
      club: text(p.replace(/<a[^>]*>.*?<\/a>/, "").replace(/^\s*,/, "")),
    }));
}

// Match list: header rows name the round ("Pulje 1", "Kvartfinaler", "Finale") and are listed
// final-first. Returned in playing order: groups, then knockout rounds up to the final.
function parseMatches(html) {
  const blocks = [];
  for (const row of html.split(/<tr/).slice(1)) {
    const header = row.match(/class='headrow'><td[^>]*>(.*?)<\/td>/);
    if (header) {
      blocks.push({ round: text(header[1]), matches: [] });
      continue;
    }
    const cells = [...row.matchAll(/<td class='(player[^']*)'>(.*?)<\/td>/gs)];
    if (cells.length !== 2) continue;
    const result = text(row.match(/<td class='result'>(.*?)<\/td>/s)?.[1] ?? "");
    const winnerIndex = cells.findIndex(([, cls]) => cls.includes("winner"));
    if (!blocks.length) blocks.push({ round: "", matches: [] });
    blocks.at(-1).matches.push({
      side1: parseSide(cells[0][2]),
      side2: parseSide(cells[1][2]),
      winner: winnerIndex === -1 ? null : winnerIndex + 1,
      score: result,
      walkover: /w\.?\s*o\.?/i.test(result),
    });
  }
  const groups = blocks.filter((b) => /^pulje/i.test(b.round));
  const knockout = blocks.filter((b) => !/^pulje/i.test(b.round)).reverse();
  return [...groups, ...knockout].flatMap((b) => b.matches.map((m) => ({ round: b.round, ...m })));
}

async function fetchTournament({ tournamentId, classId, title, season }) {
  const first = await events(classId);
  const info = parseInfo(first.Info ?? "");
  // Not over yet: report without fetching matches, so a later run gets the final results.
  if (!info.endDate || info.endDate >= today) return { unfinished: true, startDate: info.startDate, endDate: info.endDate };
  // The class dropdown lists every class in the tournament: <option value="24993">SEN E</option>
  const classes = [...(first.Html.match(/<select[^]*?<\/select>/)?.[0] ?? "").matchAll(/<option value="(\d+)"[^>]*>(.*?)<\/option>/g)].map(
    ([, id, name]) => ({ id, name: text(name) })
  );
  if (!classes.length) classes.push({ id: classId, name: "" });

  const matches = [];
  for (const cls of classes) {
    const ev = cls.id === classId ? first : await events(cls.id);
    for (const e of ev.Events ?? []) {
      const res = await call("SearchTournamentMatches", {
        tournamentclassid: cls.id,
        tournamenteventid: String(e.tournamentEventID),
        clientselectfunction: "SelectTournamentClass1",
      });
      for (const m of parseMatches(res.Html ?? "")) {
        matches.push({ className: cls.name, discipline: e.discipline, ...m });
      }
    }
  }
  // No results yet: asked about again tomorrow, for a week
  if (!matches.length && info.endDate >= weekAgo) return { unfinished: true, startDate: info.startDate, endDate: info.endDate, noResults: true };
  return {
    tournamentId,
    name: info.name || title,
    title,
    season,
    startDate: info.startDate,
    endDate: info.endDate,
    classes: classes.map((c) => c.name),
    fetchedAt: new Date().toISOString(),
    matches,
  };
}

const arg = (name) => process.argv[process.argv.indexOf(name) + 1];
const refetch = process.argv.includes("--refetch");
const seasons = process.argv.includes("--season")
  ? [+arg("--season")]
  : Array.from({ length: currentSeason() - FIRST_SEASON + 1 }, (_, i) => FIRST_SEASON + i);

await mkdir(OUT, { recursive: true });
const done = new Set(refetch ? [] : (await readdir(OUT)).map((f) => +f.replace(".json", "")));
// Saved tournaments still missing results in some events: fetched again while the recheck is due
const weekly = process.argv.includes("--check-dates");
const analyses = analysesByPortalen();
const incomplete = [];
for (const id of done) {
  const analysis = analyses.get(id);
  if (!analysis || !recheckDue(analysis.endDate, weekly)) continue;
  const saved = JSON.parse(await readFile(`${OUT}/${id}.json`, "utf8"));
  const missing = missingResults(analysis, saved.matches);
  if (!missing.length) continue;
  done.delete(id);
  incomplete.push(`${id} ${analysis.name} (${missing.map((e) => `${e.className} ${e.discipline}`).join(", ")})`);
}
if (incomplete.length) console.error(`Missing results, asked again:\n  ${incomplete.join("\n  ")}`);

const tournaments = [];
for (const year of seasons) {
  const found = await seasonTournaments(year);
  console.error(`${year}/${year + 1}: ${found.length} tournaments`);
  tournaments.push(...found);
}
// Unfinished tournaments' end dates (tournament id -> yyyy-mm-dd): no need to ask before then; and their start dates
// (one whose start isn't known yet, saved before they were kept, is asked about once)
await mkdir(`${DIR}data/cache`, { recursive: true });
const ends = JSON.parse(await readFile(ENDS, "utf8").catch(() => "{}"));
const starts = JSON.parse(await readFile(STARTS, "utf8").catch(() => "{}"));
const notOver = (t) => !process.argv.includes("--check-dates") && ends[t.tournamentId] >= today && t.tournamentId in starts;
const unsaved = tournaments.filter((t) => !done.has(t.tournamentId));
const waiting = unsaved.filter(notOver);
const pending = unsaved.filter((t) => !notOver(t));
const todo = pending.slice(0, process.argv.includes("--limit") ? +arg("--limit") : undefined);
console.error(`${tournaments.length} tournaments: ${tournaments.length - unsaved.length} already fetched, ${waiting.length} not over yet, ${todo.length} to fetch`);
if (process.argv.includes("--dry-run")) process.exit(0);

let failed = 0;
let unfinished = 0;
const savedNow = new Set();
let next = 0;
async function worker() {
  while (next < todo.length) {
    const i = next++;
    const t = todo[i];
    const label = `[${i + 1}/${todo.length}] ${t.tournamentId} ${t.title}`;
    try {
      const result = await fetchTournament(t);
      if (result.unfinished) {
        unfinished++;
        if (result.endDate) ends[t.tournamentId] = result.endDate;
        starts[t.tournamentId] = result.startDate ?? null;
        console.error(`${label}: ${result.noResults ? "no results yet" : "not finished"} (${result.endDate ?? "no date"}), skipped`);
        continue;
      }
      await writeFile(`${OUT}/${t.tournamentId}.json`, JSON.stringify(result));
      savedNow.add(t.tournamentId);
      delete ends[t.tournamentId];
      delete starts[t.tournamentId];
      console.error(`${label}: ${result.startDate}, ${result.matches.length} matches`);
    } catch (err) {
      failed++;
      console.error(`${label}: FAILED ${err.message}`);
      await appendFile(ERRORS, `${new Date().toISOString()} ${t.tournamentId} ${err.message}\n`);
    }
  }
}
await Promise.all(Array.from({ length: CONCURRENCY }, worker));
await writeFile(ENDS, JSON.stringify(ends, null, 1));
await writeFile(STARTS, JSON.stringify(starts, null, 1));
await writeFile(UNSAVED, JSON.stringify(unsaved.filter((t) => !savedNow.has(t.tournamentId)).map((t) => ({ id: t.tournamentId, title: t.title })), null, 1));
console.error(`Done. ${todo.length - failed - unfinished} saved, ${unfinished} not finished, ${failed} failed`);
