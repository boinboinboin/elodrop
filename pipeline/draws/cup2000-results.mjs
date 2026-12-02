// Results of tournaments being played, from their Cup2000 draws (data/upcoming/raw, upcoming.mjs),
// so the matches of a weekend are rated the night after they're played. badmintonportalen gets a
// tournament's results only after it has ended (fetch-portalen.mjs fetches it then): until there
// is a data/portalen/<id>.json for it, its matches played so far are taken from the draw, in the
// same shape as fetch-portalen.mjs writes, and once there is, that is used instead, so finished
// tournaments are rated from badmintonportalen as before. Results can come late, to either: an event
// (class and discipline) badmintonportalen's file has no matches in is still taken from the draw, until
// badmintonportalen has it (not for a tournament that wasn't played, `cancelled` in its analysis).
// missingResults says which events of a finished tournament still lack results, for the fetch scripts
// to ask again (recheckDue: nightly for RECHECK_DAYS after it ended, then weekly).
// Players are identified by name: from identities.txt (a name in the draw that isn't the player's on
// badmintonportalen), the tournament's entry list on badmintonportalen (the event's, then the whole
// tournament's), then the player register if only one player has that name. Matches
// with a player not identified are left out until the tournament's results are fetched.
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { unescape, parsePlayer } from "../fetch/fetch-tournament.mjs";
import { PIPELINE as DIR } from "../paths.mjs";

const RAW = `${DIR}data/upcoming/raw`;
const ANALYSES = `${DIR}data/upcoming`;
const today = () => new Date().toISOString().slice(0, 10);
const addDays = (day, n) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

// Late results: a finished tournament with events still without results is asked about again every
// night for this many days after it ended, then in the weekly runs
export const RECHECK_DAYS = 30;
// Earlier seasons' draws (upcoming.mjs --season … --from …) are kept for analysis, but count elsewhere only from a day:
// - their matches are rated (events badmintonportalen has no results for) from DRAW_MATCHES_FROM, this season's 1 July
//   when the backfill came: badmintonportalen already has the earlier ones, and a class named differently on the two
//   (Askøy Open 2026's "U11", "U11 A" on badmintonportalen) would count its matches twice (27 in Jan–Jun 2026);
// - they get pages on the site (export.mjs) from DRAW_PAGES_FROM: every page is a cache write each time it's crawled
//   after a deploy, so thousands of old ones would cost every time.
export const DRAW_MATCHES_FROM = "2026-07-01";
export const DRAW_PAGES_FROM = "2026-01-01";

/**
 * The events of a tournament's analysis (data/upcoming/<cup2000 id>.json, upcoming.mjs) that still lack
 * results after it ended. With badmintonportalen's matches (for fetch-portalen.mjs): the events without
 * a match there in their class and discipline. Without: the events the analysis marks `resultsMissing`,
 * without results on Cup2000 nor badmintonportalen (for upcoming.mjs, which fetches their draws again).
 * None for a tournament not over yet or not played (cancelled). The analysis leaves out events with a
 * single entry, which have no matches.
 */
export function missingResults(analysis, portalenMatches = null, day = today()) {
  if (!analysis?.endDate || analysis.endDate >= day || analysis.cancelled) return [];
  // (an analysis from before the flag was kept: the events not played, so the first run after it still fetches them)
  if (!portalenMatches) return analysis.events.filter((e) => e.resultsMissing ?? !e.played);
  const has = new Set(portalenMatches.map((m) => `${m.className}|${m.discipline}`));
  return analysis.events.filter((e) => !has.has(`${e.className}|${e.discipline}`));
}

/** Whether a finished tournament with missing results is asked about again: nightly for RECHECK_DAYS after it ended, then only in the weekly runs */
export const recheckDue = (endDate, weekly, day = today()) => weekly || addDays(endDate, RECHECK_DAYS) >= day;

/** The tournaments' analyses (data/upcoming/*.json) by badmintonportalen id */
export function analysesByPortalen() {
  const byId = new Map();
  if (!existsSync(ANALYSES)) return byId;
  for (const f of readdirSync(ANALYSES).filter((f) => f.endsWith(".json"))) {
    const a = JSON.parse(readFileSync(`${ANALYSES}/${f}`, "utf8"));
    if (a.portalenId) byId.set(a.portalenId, a);
  }
  return byId;
}

// Cup2000 event code (e=) -> badmintonportalen discipline and its heading in the entry lists
export const EVENTS = {
  0: { pool: "men", discipline: "MensSingles", heading: "Herresingle" },
  1: { pool: "mensDoubles", discipline: "MensDoubles", heading: "Herredouble" },
  2: { pool: "women", discipline: "WomensSingles", heading: "Damesingle" },
  3: { pool: "womensDoubles", discipline: "WomensDoubles", heading: "Damedouble" },
  4: { pool: "mixedDoubles", discipline: "MixedDoubles", heading: "Mixeddouble" },
};

export const normalize = (s) =>
  s.toLowerCase().replace(/æ/g, "ae").replace(/ø/g, "o").replace(/å/g, "a").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z ]/g, " ").replace(/\s+/g, " ").trim();

// A draw's name that isn't a player: "Vinner av Pulje 3", "Winner of match 12", "Bye"
const notPlayer = (name) => /vinner|pulje|winner|loser|^bye$/i.test(name.trim());

// "10/15 15/13 6/15" (side 1's points first) -> "10/15,15/13,6/15", as on badmintonportalen; a
// walkover ("9/10 W.O.") as written
const isWalkover = (s) => /w\.?\s*o/i.test(s ?? "");
const score = (s) => (isWalkover(s) ? s.trim() : (s ?? "").trim().split(/\s+/).filter(Boolean).join(","));

// Knockout round by its number of matches, named as on badmintonportalen (rate.mjs orders by it)
const roundName = (size) => (size === 1 ? "Finale" : size === 2 ? "Semifinaler" : size === 4 ? "Kvartfinaler" : `1/${size}`);

// The played matches of one event's draw pages: group matches first, then the knockout rounds in
// playing order, each { round, names1, names2, winner, score, walkover }
function playedMatches(pages) {
  const out = [];
  const add = (round, names1, names2, m) => {
    if (m[5] !== 1 && m[5] !== 2) return;
    if (!names1?.length || !names2?.length || [...names1, ...names2].some(notPlayer)) return;
    out.push({ round, names1, names2, winner: m[5], score: score(m[3]), walkover: isWalkover(m[3]) });
  };
  for (const page of pages.filter((p) => p.renderMethod === 3)) {
    // [title, standings rows [index, ?, ?, ?, place, names, ...], [matches, venues]]
    const [title, rows, [matches]] = page.data;
    const names = new Map(rows.filter((row) => row[5]?.length).map((row) => [row[0], row[5]]));
    const group = +(unescape(title).match(/(?:group|pulje)\s*(\d+)\s*$/i)?.[1] ?? 0) || 1;
    for (const m of matches) add(`Pulje ${group}`, names.get(m[8]), names.get(m[9]), m);
  }
  for (const page of pages.filter((p) => p.renderMethod === 4)) {
    // [title, players [[position, empty, place, names]], rounds [[size, [matches, venues]]]]: a
    // position keeps its player through the rounds (a match's winner plays on from their position)
    const names = new Map(page.data[1].filter(([, empty, , list]) => !empty && list?.length).map(([position, , , list]) => [position, list]));
    for (const [, [list]] of page.data[2]) for (const m of list) add(roundName(list.length), names.get(m[8]), names.get(m[9]), m);
  }
  return out;
}

// identities.txt: a draw's name, by its hash (so the file doesn't name anyone), -> player id
export const nameHash = (name) => createHash("sha256").update(normalize(name)).digest("hex").slice(0, 16);
let identities = null;
export function knownAs(name) {
  if (!identities) {
    const file = `${DIR}inputs/identities.txt`;
    const lines = existsSync(file) ? readFileSync(file, "utf8").split("\n") : [];
    identities = new Map(lines.map((l) => l.replace(/#.*/, "").trim().split(/\s+/)).filter((f) => f.length === 2).map(([hash, id]) => [hash, +id]));
  }
  return identities.get(nameHash(name)) ?? null;
}

let register = null; // normalized name -> [player] from data/players.json
function fromRegister(name) {
  if (!register) {
    register = new Map();
    const file = `${DIR}data/players.json`;
    for (const p of existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : []) {
      const key = normalize(p.name);
      register.set(key, [...(register.get(key) ?? []), p]);
    }
  }
  const found = register.get(normalize(name)) ?? [];
  return found.length === 1 ? found[0].id : null;
}

// One side of a draw ("Name, Club" each) as badmintonportalen's [{ id, name, club }]
function side(names, eventPlayers, allPlayers) {
  return names.map((n) => {
    const { name, club } = parsePlayer(n);
    const key = normalize(name);
    const same = (p) => normalize(p.name) === key;
    const listed = eventPlayers.find(same) ?? allPlayers.find(same);
    return { id: knownAs(name) ?? listed?.id ?? fromRegister(name), name, club: club ?? "" };
  });
}

// The tournaments with a Cup2000 draw and played matches not on badmintonportalen yet, as
// fetch-portalen.mjs's files: { tournamentId, name, startDate, endDate, provisional, matches }. For a
// tournament badmintonportalen has, only the events (class and discipline) its file has no matches in
// (results that came late), unless the tournament wasn't played (cancelled in its analysis). Not before DRAW_MATCHES_FROM.
export function provisionalTournaments() {
  if (!existsSync(RAW)) return [];
  const tournaments = [];
  for (const file of readdirSync(RAW).filter((f) => f.endsWith(".json")).sort()) {
    const raw = JSON.parse(readFileSync(`${RAW}/${file}`, "utf8"));
    if (!raw.portalenId || !raw.info?.startDate || raw.info.startDate < DRAW_MATCHES_FROM) continue;
    const portalenFile = `${DIR}data/portalen/${raw.portalenId}.json`;
    let onPortalen = null; // "class|discipline" of the events badmintonportalen has matches in
    if (existsSync(portalenFile)) {
      const analysisFile = `${ANALYSES}/${raw.cupId}.json`;
      if (existsSync(analysisFile) && JSON.parse(readFileSync(analysisFile, "utf8")).cancelled) continue;
      onPortalen = new Set(JSON.parse(readFileSync(portalenFile, "utf8")).matches.map((m) => `${m.className}|${m.discipline}`));
    }
    const allPlayers = raw.info.lists.flatMap((l) => l.entries.flat());
    const matches = [];
    for (const draw of raw.draws) {
      const event = EVENTS[draw.e];
      if (!event || onPortalen?.has(`${draw.className}|${event.discipline}`)) continue;
      const eventPlayers = raw.info.lists.filter((l) => l.className === draw.className && l.heading === event.heading).flatMap((l) => l.entries.flat());
      for (const m of playedMatches(draw.pages)) {
        matches.push({
          className: draw.className,
          discipline: event.discipline,
          round: m.round,
          side1: side(m.names1, eventPlayers, allPlayers),
          side2: side(m.names2, eventPlayers, allPlayers),
          winner: m.winner,
          score: m.score,
          walkover: m.walkover,
        });
      }
    }
    if (!matches.length) continue;
    // Group stages first, then the knockout rounds, as badmintonportalen lists them
    matches.sort((a, b) => /^pulje/i.test(b.round) - /^pulje/i.test(a.round));
    tournaments.push({ tournamentId: raw.portalenId, name: raw.info.name, startDate: raw.info.startDate, endDate: raw.info.endDate, provisional: true, matches });
  }
  return tournaments;
}

// node draws/cup2000-results.mjs --hash "First Last": the name's hash for identities.txt
const hashAt = process.argv.indexOf("--hash");
if (process.argv[1] === new URL(import.meta.url).pathname && hashAt !== -1) console.log(nameHash(process.argv[hashAt + 1] ?? ""));
