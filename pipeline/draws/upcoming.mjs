// Tournament draws: each event's draw from Cup2000, the players identified from the entry list on
// badmintonportalen ("deltakerliste"), how lucky each player's draw is by their ratings and, once
// the tournament is played, how the predictions turned out.
// Usage: node draws/upcoming.mjs                    upcoming tournaments with a published draw (found
//                                             from the season plan: registration closed in the
//                                             last 45 days, not over yet), and the ones that ended
//                                             in the last week, once more after they ended, for
//                                             their final results; and finished ones with events
//                                             still without results, every night for 30 days after
//                                             they ended (late results)
//        node draws/upcoming.mjs --season 2026      every tournament of the 2026/27 season whose
//                                             registration has closed, played ones too (finished
//                                             ones already fetched after they ended are kept,
//                                             unless results are still missing: the weekly check)
//        node draws/upcoming.mjs --season 2025 --from 2026-01-01   the same, only the tournaments starting on
//                                             or after that day (filling in an earlier season's draws)
//        node draws/upcoming.mjs --portalen 7076    one tournament by its badmintonportalen id
//        node draws/upcoming.mjs --cup2000 11094    one tournament by its Cup2000 id (the badmintonportalen
//                                             tournament is found by its link to the draw)
//        node draws/upcoming.mjs --portalen 7111 --cup2000 11120   both, for a tournament whose page on
//                                             badmintonportalen doesn't link to its draw
//        node draws/upcoming.mjs --offline          recalculate the saved tournaments from their saved draw
//                                             and entry list (after rate.mjs), without fetching: this
//                                             season's, and earlier seasons' only when not analysed yet
//                                             or on an earlier rating scale (finished seasons are kept)
//        --all                                with --offline: every saved tournament, earlier seasons
//                                             too (after the parsing or the analysis changes)
//        node draws/upcoming.mjs --fetch-only       only download the draws (with --season too), without
//                                             analysing them (then --offline does that)
//        --refetch                            fetch finished tournaments again
//        --unlock                             analyse started tournaments again (with --offline:
//                                             every saved one, as --all), locking them as they are now
// Run after rate.mjs. Writes data/upcoming/<cup2000 id>.json and the list data/upcoming.json; the
// fetched Cup2000 pages and entry list are kept in data/upcoming/raw/<cup2000 id>.json. A tournament
// whose draw moved to another Cup2000 tournament keeps only the new one (data/upcoming-moved.json:
// old id → new; dropMovedDraws).
//
// Ratings are from the end of the week before the tournament (weekly histories), so a played
// tournament is predicted as it would have been beforehand.
// Draw luck: each event is simulated (draw-sim.mjs) with the actual draw and with random redraws
// of the same entries (the official seeds placed by the rules, see "Official seeding" below). An entry's luck is its expected rounds (or, in events
// that place everyone, as the X classes, its expected placement) in the actual draw against the
// average over redraws. Events with a single group have no luck (everyone plays everyone).
// Played draws: Cup2000 then lists the players who came through instead of "Vinner av Pulje 3",
// and draw positions instead of "Winner of match 12"; the structure is rebuilt from where each
// player finished in their group and which match each position played before. Replaying the
// actual winners gives each entry's actual rounds, placement and win.
// Locked at the start: from the day after a tournament starts (or once its draw has a result), each
// event keeps what it was before: the players and their ratings, the seeds, the chances and the draw
// luck, from the last analysis before (lockedOn). Later runs only add the results, and the luck from
// withdrawals on top, with those ratings. An event whose entries changed after the start is
// analysed again (and locked as it is then). A tournament first analysed after its start is locked
// from then on.
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { call, text } from "../fetch/portalen.mjs";
import { fetchTournamentInfo, service, unescape, parsePlayer } from "../fetch/fetch-tournament.mjs";
import { NEWCOMER, entrySpread, maxRounds, seedCount, simulate, spreadChance, stageLevels, winsSpread } from "./draw-sim.mjs";
import { regionLookup } from "../rating/rate.mjs";
import { AGE_GROUPS, LISTS, rankingList, versions } from "../rating/ranking-lists.mjs";
import * as R from "../rating/rules.mjs";
import { EVENTS, analysesByPortalen, knownAs, missingResults, normalize, recheckDue } from "./cup2000-results.mjs";
import { tidyName } from "../rating/names.mjs";
import { PIPELINE as DIR } from "../paths.mjs";

const OUT = `${DIR}data/upcoming`;
const RUNS = 20000;
const today = new Date().toISOString().slice(0, 10);
const DAY_MS = 86_400_000;
const addDays = (day, n) => new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);

const HEADING = Object.fromEntries(Object.values(EVENTS).map((e) => [e.discipline, e.heading]));
const SINGLES = new Set(["men", "women"]);
// Tournaments that were drawn but not played, by badmintonportalen id, with why: a reason code
// the site shows in its languages (web/messages/*/tournaments.json, page.cancelledReasons; a new
// reason needs its text there). A tournament whose name says "AVLYST" (cancelled) counts too, as
// "cancelled".
const CANCELLED = {
  7093: "kingMourning", // cancelled at the last minute, in mourning for the King
};

// ---- badmintonportalen: season plan, tournament info and entry list ----

const seasonId = (day) => `200${+day.slice(5, 7) >= 7 ? day.slice(0, 4) : +day.slice(0, 4) - 1}`;

async function seasonPlan(season) {
  const { html } = await call("GetSeasonPlan", {
    seasonid: season, regionids: null, agegroupids: null, classids: null, strfrom: "", strto: "", strweekno: "", strweekno2: "",
    georegionids: null, clubid: "", disciplines: null, playerid: "", birthdate: "", age: "", points: "", gender: "",
    publicseasonplan: true, showleague: false, selectclientfunction: "SelectTournamentClass1", page: 0,
  });
  return [...html.matchAll(/SelectTournamentClass1\((\d+), (\d+)\);[^]*?<td class='title'>(.*?)<\/td><td class='lastregistration'>(.*?)<\/td>/g)].map(
    ([, tournamentId, classId, title, deadline]) => ({ tournamentId: +tournamentId, classId, title: text(title), deadline: text(deadline).split(".").reverse().join("-") })
  );
}

// Entry list of every class (a negative class id asks for the whole tournament): per class and
// discipline the entries, each [{ id, name, club }] (an unknown partner, "X-makker", is left out).
// Also the tournament info: name, dates and the Cup2000 id from its link to the draw.
async function entryList(classId) {
  const res = await call("SearchRegistrationsByClass", { tournamentclassid: `-${classId}`, clientselectfunction: "SelectTournamentClass1" });
  const info = res.ClassInfo ?? "";
  const dates = (info.match(/Dato:.*?<\/tr>/s)?.[0].match(/\d{2}\.\d{2}\.\d{4}/g) ?? []).map((d) => d.split(".").reverse().join("-"));
  const entries = [];
  let className = "";
  for (const [, tag, body] of (res.Html ?? "").matchAll(/<(h2|h3)>(.*?)<\/\1>|<tr(?: class='alt')?><td>(.*?)<\/td>/gs).map((m) => [m[0], m[1] ?? "tr", m[2] ?? m[3]])) {
    if (tag === "h2") className = text(body);
    else if (tag === "h3") entries.push({ className, heading: text(body), entries: [] });
    else if (entries.length && /VisSpiller/.test(body)) {
      entries.at(-1).entries.push(
        body.split(/<br\s*\/?>/).filter((p) => /VisSpiller/.test(p)).map((p) => ({
          id: +p.match(/VisSpiller\/#(\d+)/)[1],
          name: text(p.match(/<a[^>]*>(.*?)<\/a>/)[1]),
          club: text(p.replace(/^[^<]*<a[^>]*>.*?<\/a>/, "").replace(/^\s*,/, "")),
        }))
      );
    }
  }
  return {
    name: text(info.match(/<h2>(.*?)<\/h2>/s)?.[1] ?? "").replace(/^\d{2}\.\d{2}\.\d{4}\s*/, ""),
    startDate: dates[0] ?? null,
    endDate: dates.at(-1) ?? null,
    cup2000Id: +(info.match(/cup2000\.\w+\/[^'"]*tournamentid=(\d+)/i)?.[1] ?? 0) || null,
    lists: entries,
  };
}

// ---- Cup2000: the draw of each event ----

// "Vinner av Pulje 3" → { group 3, rank 1 }; "Nr. 2 fra Pulje 3", "2. plass i pulje 3" → rank 2;
// "Nr. 2 fra Pulje X" → the best runner-up of all groups ({ bestOfRank: 2 })
function placeholder(name) {
  const m = name.match(/^(?:(vinner)|nr\.?\s*(\d+)|(\d+)\.\s*(?:plass)?)\s*(?:av|i|fra)?\s*pulje\s*(\d+|x)\s*$/i);
  if (!m) return null;
  const rank = m[1] ? 1 : +(m[2] ?? m[3]);
  return /x/i.test(m[4]) ? { bestOfRank: rank } : { group: +m[4], rank };
}
const groupNumber = (title) => +(title.match(/(?:group|pulje)\s*(\d+)\s*$/i)?.[1] ?? 0);
// A stage deciding places: "Herresingle U15 X 5-6 plassen" → [5, 6]; "Sluttspill 5.plass" (a
// match for 5th) → [5, 6]
const stagePlaces = (title) => {
  const range = title.match(/(\d+)\s*[-–]\s*(\d+)\.?\s*plass/i);
  if (range) return [+range[1], +range[2]];
  const one = title.match(/(\d+)\.?\s*plass/i);
  return one ? [+one[1], +one[1] + 1] : null;
};

// The service pages of one event (class c, event code e): its groups and knockout stages, in order (asked for
// together: fetch-tournament.mjs keeps to a few requests at a time)
async function fetchEventPages(id, c, e) {
  const top = await service(id, { c, e });
  if (top.renderMethod !== 2) return [{ ...top, stage: 0, stageTitle: unescape(top.data[0]) }];
  const asks = top.data.flatMap(([p, groups, title]) =>
    (groups > 0 ? Array.from({ length: groups }, (_, i) => ({ c, e, p, g: i + 1 })) : [{ c, e, p }]).map((params) => ({ params, title })),
  );
  return Promise.all(asks.map(async ({ params, title }) => ({ ...(await service(id, params)), stage: params.p, stageTitle: unescape(title) })));
}

// One event as a draw-sim event, with its entries' names and, once played, its results: the
// winner of each match (1 or 2, keyed by match number) and each group's final order. Null if there
// is no draw yet (no entries).
function parseEvent(pages) {
  const entries = []; // { names: ["Name, Club", ...] }
  const slotOf = new Map(); // names key -> slot
  const slot = (names) => {
    const key = names.join(" + ");
    if (!slotOf.has(key)) {
      slotOf.set(key, entries.length);
      entries.push({ names });
    }
    return slotOf.get(key);
  };
  const groups = [];
  const stages = new Map();
  const finals = new Map(); // stage -> its final, once played
  const winners = {}; // match no -> 1 | 2 (0: not played)
  const scores = {}; // match no -> its score as Cup2000 gives it ("21/15 18/21 21/19", side 1's points first; "" before)
  const walkovers = new Set();
  const groupOrder = []; // group index -> slots in final order, once played
  const withdrawals = new Map(); // slot -> number of the first match it lost by walkover
  const playedSlots = new Set(); // slots that played a match (one with a result that isn't a walkover)
  const placing = new Map(); // slot -> { group number, rank } once the group is played
  const unknownPlaceholders = new Set();
  // A match's result; `sides` (slots of side 1 and 2, if known) to note who lost by walkover
  const record = (m, sides = []) => {
    winners[String(m[0])] = m[5] === 1 || m[5] === 2 ? m[5] : 0;
    scores[String(m[0])] = m[3] ?? "";
    if ((m[5] === 1 || m[5] === 2) && !/w\.?\s*o/i.test(m[3] ?? "")) for (const s of sides) if (s !== undefined) playedSlots.add(s);
    if (/w\.?\s*o/i.test(m[3] ?? "") && (m[5] === 1 || m[5] === 2)) {
      walkovers.add(String(m[0]));
      const loser = sides[m[5] === 1 ? 1 : 0];
      if (loser !== undefined && !(withdrawals.get(loser) <= +m[0])) withdrawals.set(loser, +m[0]);
    }
  };

  for (const page of pages.filter((p) => p.renderMethod === 3)) {
    // [title, standings rows [index, ?, ?, ?, place, names, ...], [matches, venues]]
    const data = page.data;
    const rows = data[1].filter((row) => row[5]?.length);
    const byIndex = new Map(rows.map((row) => [row[0], slot(row[5].map(unescape))]));
    const number = groupNumber(unescape(data[0])) || groups.length + 1;
    const matches = data[2][0].filter((m) => byIndex.has(m[8]) && byIndex.has(m[9]));
    matches.forEach((m) => record(m, [byIndex.get(m[8]), byIndex.get(m[9])]));
    groups.push({ name: unescape(data[0]), number, slots: [...byIndex.values()], matches: matches.map((m) => [byIndex.get(m[8]), byIndex.get(m[9]), String(m[0])]) });
    // Played: each row's place ("1", "2", ...); a row without one (a player who withdrew) comes
    // after the ranked ones
    const ranked = rows.filter((row) => +row[4] > 0).length;
    let unranked = ranked;
    const places = rows.map((row) => [byIndex.get(row[0]), +row[4] > 0 ? +row[4] : ++unranked]);
    if (ranked > 0 && ranked >= rows.length - 2) {
      groupOrder[groups.length - 1] = places.sort((a, b) => a[1] - b[1]).map(([s]) => s);
      for (const [s, p] of places) placing.set(s, { group: number, rank: p });
    }
  }

  for (const page of pages.filter((p) => p.renderMethod === 4)) {
    // [title, players [[position, empty, place, names]], rounds [[size, [matches, venues]]]]
    const data = page.data;
    const byPosition = new Map();
    const slotAt = new Map(); // position -> slot (in a played draw)
    for (const [position, empty, , names] of data[1]) {
      const list = (names ?? []).map(unescape);
      if (!list.length) continue;
      // A group place left empty (its player withdrew) is still that place in the draw
      const ph = list.length === 1 ? placeholder(list[0]) : null;
      if (ph) byPosition.set(position, ph);
      else if (empty) continue;
      else if (/vinner|pulje|winner/i.test(list[0])) unknownPlaceholders.add(list[0]);
      else {
        // A played draw lists the player who came through a group: their group place
        const s = slot(list);
        slotAt.set(position, s);
        byPosition.set(position, placing.get(s) ?? { slot: s });
      }
    }
    // Rounds in playing order; a position that played earlier in this stage is that match's
    // winner (or, if it lost there, its loser: a play-off for third)
    const seen = new Map(); // position -> { no, won }
    const matches = [];
    for (const [size, [list]] of data[2]) {
      for (const m of list) {
        const no = String(m[0]);
        record(m, [slotAt.get(m[8]), slotAt.get(m[9])]);
        // The final: the round of one match (a play-off for third comes after it, as round -3).
        // Played: both players, the winner and the score ("21/15 18/21 21/19", side 1's points first)
        if (size === 1 && (m[5] === 1 || m[5] === 2) && slotAt.has(m[8]) && slotAt.has(m[9])) {
          finals.set(page.stage, { sides: [slotAt.get(m[8]), slotAt.get(m[9])], winner: m[5], score: m[3] ?? "" });
        }
        const sides = [[m[8], m[6]], [m[9], m[7]]].map(([position, label], i) => {
          if (position >= 0) {
            const before = seen.get(position);
            if (before) return before.won ? { winnerOf: before.no } : { loserOf: before.no };
            return byPosition.get(position) ?? null;
          }
          const ref = (label ?? []).join(" ").match(/(winner|loser) of match (\d+)/i);
          return ref ? { [ref[1].toLowerCase() === "winner" ? "winnerOf" : "loserOf"]: ref[2] } : null;
        });
        [m[8], m[9]].forEach((position, i) => position >= 0 && seen.set(position, { no, won: m[5] === i + 1 }));
        // For the bracket (bracketOf): each side's entry where the draw names it (a played draw names the player who
        // came through, also where the side is "winner of match 12"), the winner (0: not played) and the score
        // (side 1's points first); the simulation reads only `no` and `sides`
        const at = [m[8], m[9]].map((position) => slotAt.get(position) ?? null);
        matches.push({ no, sides, at, winner: m[5] === 1 || m[5] === 2 ? m[5] : 0, score: m[3] ?? "" });
      }
    }
    if (!stages.has(page.stage)) stages.set(page.stage, { title: page.stageTitle, matches: [] });
    stages.get(page.stage).matches.push(...matches);
  }
  if (!entries.length) return null;

  // Group places point at the group's number; the simulation wants its index
  const groupIndex = new Map(groups.map((g, i) => [g.number, i]));
  const stageList = [...stages.values()].map((s) => ({
    ...s,
    places: stagePlaces(s.title),
    matches: s.matches.map((m) => ({ ...m, sides: m.sides.map((src) => (src?.group !== undefined ? { group: groupIndex.get(src.group), rank: src.rank } : src)) })),
  }));
  // The main knockout: the one the group winners go to (the A play-off; a B play-off for the rest
  // is another stage), or the first
  const fedByWinners = stageList.findIndex((s) => s.matches.some((m) => m.sides.some((src) => src?.rank === 1)));
  stageList.forEach((s, i) => (s.main = i === (fedByWinners >= 0 ? fedByWinners : 0)));
  // The main knockout's final, from the winner's side: [winner's points, runner-up's] per set, or a walkover
  const mainStage = [...stages.keys()][stageList.findIndex((s) => s.main)];
  const played = finals.get(mainStage);
  const final = !played
    ? null
    : {
        winner: played.sides[played.winner - 1],
        runnerUp: played.sides[2 - played.winner],
        walkover: /w\.?\s*o/i.test(played.score),
        sets: [...played.score.matchAll(/(\d+)\s*[/-]\s*(\d+)/g)].map(([, a, b]) => (played.winner === 1 ? [+a, +b] : [+b, +a])),
      };
  // A group match never played because both its entries withdrew (each lost a match in the event by
  // walkover): it has no result, and needs none, as neither came through (Bygdø Høsttreff 2026, U13 A)
  const unplayed = groups.flatMap((g) => g.matches).filter(([a, b, no]) => winners[no] === 0 && withdrawals.has(a) && withdrawals.has(b)).map(([, , no]) => no);
  // Played once every other match with two players has a winner
  const event = { slots: entries.length, groups, stages: stageList };
  const decided = Object.entries(winners).filter(([no]) => !unplayed.includes(no)).map(([, w]) => w);
  const done = decided.length > 0 && decided.every((w) => w > 0);
  return {
    title: pages[0].stageTitle,
    entries,
    event,
    results: done ? { winners, groupOrder, walkovers: [...walkovers], withdrawals: [...withdrawals], played: [...playedSlots], unplayed } : null,
    // Each match's winner and score so far, also while it's played (the groups' results: groupMatchesOf)
    played: { winners, scores },
    final: done ? final : null,
    unknownPlaceholders: [...unknownPlaceholders],
  };
}

async function fetchDraws(id) {
  const front = await service(id);
  if (!front) throw new Error(`Cup2000 tournament ${id} not found`);
  const events = [];
  for (const [, cls, links] of front.data.matchAll(/<tr><td>([^<]+)<\/td><td>(.*?)<\/td><\/tr>/g)) {
    for (const [, c, e] of links.matchAll(/[?&]c=(\d+)&e=(\d+)"/g)) if (EVENTS[e]) events.push({ className: unescape(cls).trim(), c, e: +e });
  }
  // (all events together, in order)
  return Promise.all(events.map(async ({ className, c, e }) => ({ className, e, pages: await fetchEventPages(id, c, e) })));
}

// ---- Official seeding: the ranking points ----

// NBF's rules seed by the ranking list valid the Wednesday after the registration deadline (a
// Tuesday): the first version published from the day after the deadline, or until that's out the
// newest. The version is settled when the draw is first published (fetched) and kept from then on,
// as the organiser seeds with the list there is then. Each age group's lists of that version are kept as { list: { player id: points } } in
// data/ranking/seeding/<version>/<age group>.json, fetched once (a version doesn't change).
const SEEDING = `${DIR}data/ranking/seeding`;
const ageGroup = (className) => className.trim().split(/\s+/)[0];
const seasonVersions = new Map();
async function seedingVersion(deadline) {
  const day = addDays(deadline, 1);
  const season = seasonId(day);
  if (!seasonVersions.has(season)) seasonVersions.set(season, await versions(season));
  const list = seasonVersions.get(season); // newest first
  const version = list.filter((v) => v >= day).at(-1) ?? list[0];
  return version ? { deadline, season, version } : null;
}

// The lists of the tournament's age groups (those with a ranking: not U11 or "Åpen"), unless saved
async function fetchSeedingLists({ season, version }, classNames) {
  for (const age of new Set(classNames.map(ageGroup))) {
    const file = `${SEEDING}/${version}/${age}.json`;
    if (!AGE_GROUPS[age] || existsSync(file)) continue;
    const { group, first } = AGE_GROUPS[age];
    const lists = {};
    for (const [list, offset] of Object.entries(LISTS)) {
      lists[list] = Object.fromEntries((await rankingList(season, group, first + offset, version)).rows.map((r) => [r.id, r.points]));
    }
    mkdirSync(`${SEEDING}/${version}`, { recursive: true });
    writeFileSync(file, JSON.stringify({ version, ageGroup: age, ...lists }));
  }
}

// A draw's seeding: the version (from its registration deadline) and its lists, fetched if missing.
// A failure leaves the seeding by rating (and is tried again on the next run).
async function withSeeding(raw, deadline) {
  try {
    raw.seeding ??= deadline ? await seedingVersion(deadline) : null;
    if (raw.seeding) await fetchSeedingLists(raw.seeding, raw.draws.map((d) => d.className));
  } catch (err) {
    console.error(`${raw.info.name ?? raw.cupId}: ranking for the seeding not fetched: ${err.message}`);
  }
  return raw;
}

const seedingFiles = new Map();
const seedingLists = (version, className) => {
  const file = `${SEEDING}/${version}/${ageGroup(className)}.json`;
  if (!seedingFiles.has(file)) seedingFiles.set(file, existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : null);
  return seedingFiles.get(file);
};

// An event's seeds by the rules, best first: the entries with ranking points (a pair: the sum of
// its players'; mixed doubles from the men's and women's mixed lists), ties to the higher singles
// points, then the higher rating. Null when there's no list for the class (no seeding version, or
// an age group without a ranking): then the seeds are the strongest by rating. Also each entry's
// points (null without).
function officialSeeds(seeding, className, pool, event, entries) {
  const lists = seeding ? seedingLists(seeding.version, className) : null;
  if (!lists) return { seeds: null, points: entries.map(() => null) };
  const own = SINGLES.has(pool) ? [pool] : pool === "mixedDoubles" ? ["mixedMen", "mixedWomen"] : [pool];
  const sum = (ids, names) => {
    const found = ids.map((id) => names.map((n) => lists[n][id]).find((x) => x !== undefined)).filter((x) => x !== undefined);
    return found.length ? found.reduce((a, b) => a + b, 0) : null;
  };
  const points = entries.map((e) => sum(e.players.map((p) => p.id), own));
  const singles = entries.map((e) => sum(e.players.map((p) => p.id), ["men", "women"]) ?? 0);
  const seeds = [...entries.keys()]
    .filter((i) => points[i] > 0)
    .sort((a, b) => points[b] - points[a] || singles[b] - singles[a] || entries[b].rating - entries[a].rating)
    .slice(0, seedCount(event));
  return { seeds, points };
}

// ---- Players and ratings ----

// Only for analysing the draws: not read (nor there yet, in the nightly workflow, which fetches
// before it rates) when only downloading them (--fetch-only)
const { pools } = process.argv.includes("--fetch-only") ? { pools: {} } : JSON.parse(readFileSync(`${DIR}data/ratings.json`, "utf8"));
const rated = Object.fromEntries(Object.entries(pools).map(([pool, list]) => [pool, new Map(list.map((p) => [p.id, p]))]));
const byName = new Map(); // normalized name -> [player]
for (const list of Object.values(pools)) for (const p of list) {
  const key = normalize(p.name);
  if (!(byName.get(key) ?? []).some((q) => q.id === p.id)) byName.set(key, [...(byName.get(key) ?? []), p]);
}

// The player id for a name in the draw: from identities.txt, the event's entry list (same name), then anyone on
// the tournament's lists, then a rated player of that name (the one from that club if several)
function identify({ name, club }, eventList, allLists) {
  const known = knownAs(name);
  if (known) return { id: known, source: "identities" };
  const key = normalize(name);
  const same = (p) => normalize(p.name) === key;
  const found = eventList.flat().find(same) ?? allLists.flat().find(same);
  if (found) return { id: found.id, source: "entry list" };
  const candidates = byName.get(key) ?? [];
  const pick = candidates.find((p) => club && normalize(p.club ?? "") === normalize(club)) ?? (candidates.length === 1 ? candidates[0] : null);
  return pick ? { id: pick.id, source: "name" } : { id: null, source: null };
}

// The events ("class|discipline") a tournament's results on badmintonportalen have matches in
function portalenEvents(portalenId) {
  const file = `${DIR}data/portalen/${portalenId}.json`;
  if (!portalenId || !existsSync(file)) return new Set();
  return new Set(JSON.parse(readFileSync(file, "utf8")).matches.map((m) => `${m.className}|${m.discipline}`));
}

// A played tournament's results on badmintonportalen (data/portalen, fetch-portalen.mjs) name its
// players with their ids: as entry lists per class and discipline heading
function resultLists(portalenId) {
  const file = `${DIR}data/portalen/${portalenId}.json`;
  if (!portalenId || !existsSync(file)) return [];
  const lists = new Map();
  for (const m of JSON.parse(readFileSync(file, "utf8")).matches) {
    const key = `${m.className}|${HEADING[m.discipline]}`;
    if (!lists.has(key)) lists.set(key, { className: m.className, heading: HEADING[m.discipline], entries: [] });
    for (const side of [m.side1, m.side2]) if (side.every((p) => p.id)) lists.get(key).entries.push(side);
  }
  return [...lists.values()];
}

// Results from badmintonportalen, for a tournament whose results weren't entered on Cup2000: who
// beat whom among the event's entries (by player ids), with each group ranked by wins, then set and
// point difference. Null unless every group match and the final have a result there.
function portalenResults(portalenId, className, discipline, event, entries) {
  const file = `${DIR}data/portalen/${portalenId}.json`;
  if (!portalenId || !existsSync(file)) return null;
  const key = (ids) => ids.filter(Boolean).sort((a, b) => a - b).join("+");
  const entryOf = new Map(entries.map((e, i) => [key(e.players.map((p) => p.id)), i]));
  const pairs = new Map();
  const tally = new Map(); // entry -> [sets won − lost, points won − lost]
  const add = (e, sets, points) => {
    const t = tally.get(e) ?? [0, 0];
    tally.set(e, [t[0] + sets, t[1] + points]);
  };
  const matches = JSON.parse(readFileSync(file, "utf8")).matches.filter((m) => m.className === className && m.discipline === discipline && m.winner);
  for (const m of matches) {
    const [a, b] = [m.side1, m.side2].map((side) => entryOf.get(key(side.map((p) => p.id))));
    if (a === undefined || b === undefined) continue;
    pairs.set(`${a}|${b}`, m.winner === 1 ? a : b);
    const sets = (m.score ?? "").split(",").map((x) => x.split("/").map(Number)).filter(([x, y]) => x >= 0 && y >= 0);
    add(a, sets.filter(([x, y]) => x > y).length - sets.filter(([x, y]) => y > x).length, sets.reduce((s, [x, y]) => s + x - y, 0));
    add(b, sets.filter(([x, y]) => y > x).length - sets.filter(([x, y]) => x > y).length, sets.reduce((s, [x, y]) => s + y - x, 0));
  }
  if (!pairs.size) return null;
  const has = (a, b) => pairs.has(`${a}|${b}`) || pairs.has(`${b}|${a}`);
  const groupOrder = [];
  for (const [gi, g] of event.groups.entries()) {
    const list = g.matches?.length ? g.matches : g.slots.flatMap((a, i) => g.slots.slice(i + 1).map((b) => [a, b]));
    if (!list.every(([a, b]) => has(a, b))) return null;
    const wins = (e) => list.filter(([a, b]) => (a === e || b === e) && (pairs.get(`${a}|${b}`) ?? pairs.get(`${b}|${a}`)) === e).length;
    groupOrder[gi] = [...g.slots].sort((x, y) => wins(y) - wins(x) || (tally.get(y)?.[0] ?? 0) - (tally.get(x)?.[0] ?? 0) || (tally.get(y)?.[1] ?? 0) - (tally.get(x)?.[1] ?? 0));
  }
  return { winners: {}, groupOrder, pairs };
}

// Ratings at the end of the week before `day`, from the weekly histories (the current rating if
// the history doesn't reach that week; null if the player had no rating yet)
const histories = new Map();
function ratingBefore(id, pool, day) {
  if (!histories.has(id)) {
    const file = `${DIR}data/history/${id}.json`;
    histories.set(id, existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {});
  }
  const h = histories.get(id)[pool];
  const current = rated[pool].get(id);
  if (!h) return current ? { rating: current.rating, rank: current.rank } : null;
  const week = Math.floor((Date.parse(`${day}T00:00:00Z`) - Date.parse(`${h.from}T00:00:00Z`)) / DAY_MS / 7);
  if (week < 1) return null;
  if (week - 1 >= h.ratings.length) return current ? { rating: current.rating, rank: current.rank } : null;
  const rating = h.ratings[week - 1];
  return rating === null ? null : { rating, rank: h.ranks?.[week - 1] ?? null };
}

// A player's rating at the end of the week of `day` (the current rating if the history doesn't
// reach it yet; null without one)
function ratingAfter(id, pool, day) {
  if (!id) return null;
  ratingBefore(id, pool, day); // loads the history
  const h = histories.get(id)[pool];
  const current = rated[pool].get(id)?.rating ?? null;
  if (!h) return current;
  const week = Math.floor((Date.parse(`${day}T00:00:00Z`) - Date.parse(`${h.from}T00:00:00Z`)) / DAY_MS / 7);
  return week < h.ratings.length ? (h.ratings[week] ?? current) : current;
}

// Clubs' regions, to tell foreign players (no Norwegian region) as the rating system does (rate.mjs). Without the
// clubs and the leagues (not fetched), nobody counts as foreign.
const regionOf = (() => {
  try {
    return regionLookup();
  } catch (err) {
    console.error(`Clubs' regions not read (${err.message}): no player counts as foreign`);
    return () => "";
  }
})();
const isForeign = (club) => Boolean(club) && !club.includes("/") && regionOf(club) === null;

// A player's rating in the event's pool before the tournament. Without one, an estimate where newcomers play
// (NEWCOMER in draw-sim.mjs: shifted, with a spread): doubles from their singles rating (as for a new doubles player in
// rate.mjs), else the class's start rating, for a player from a foreign club with the rating system's foreign bonus
// (R.FOREIGN_START_BONUS, at most P0) and their own shift, in a junior class with the juniors'; a player not identified
// (no id) is a newcomer from the start rating too.
function ratingOf(id, pool, level, male, day, club) {
  const own = id ? ratingBefore(id, pool, day) : null;
  if (own) return { rating: own.rating, rank: own.rank, estimated: false };
  const estimate = (rating, { shift, spread }) => ({ rating: Math.round(Math.max(R.minRatingOf(pool), rating + shift)), rank: null, estimated: true, spread });
  if (!SINGLES.has(pool) && id) {
    const singles = ratingBefore(id, male ? "men" : "women", day) ?? ratingBefore(id, male ? "women" : "men", day);
    if (singles) return estimate(R.doublesSeed(singles.rating), NEWCOMER.singles);
  }
  const start = R.startRating(level, pool);
  if (isForeign(club)) return estimate(Math.min(R.P0, start + R.FOREIGN_START_BONUS * R.unitOf(pool)), NEWCOMER.foreign);
  return estimate(start, level.junior ? NEWCOMER.junior : NEWCOMER.start);
}

// ---- One tournament ----

const round = (x, d = 3) => (x === null ? null : Math.round(x * 10 ** d) / 10 ** d);
const rounded = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, round(v)]));

async function fetchRaw({ portalen, cup2000 }) {
  const info = portalen ? await entryList(portalen.classId) : { lists: [], name: null, startDate: null, endDate: null, cup2000Id: cup2000 };
  const cupId = cup2000 || info.cup2000Id;
  if (!cupId) throw new Error(`No Cup2000 draw linked from badmintonportalen tournament ${portalen.tournamentId}`);
  const draws = await fetchDraws(cupId);
  // A finished tournament fetched again (for results still missing) that hasn't changed: the saved one is
  // kept as it was, its fetchedAt too, so nothing after it changes (nor the site's pages)
  const saved = savedRaw(cupId);
  if (saved?.info?.endDate && saved.fetchedAt.slice(0, 10) > saved.info.endDate && JSON.stringify(saved.draws) === JSON.stringify(draws) && JSON.stringify(saved.info) === JSON.stringify(info)) return saved;
  // The seeding from when the draw was first published, if it was fetched before
  const raw = { cupId, portalenId: portalen?.tournamentId ?? null, fetchedAt: new Date().toISOString(), info, draws, seeding: saved?.seeding ?? null };
  if (draws.some((d) => parseEvent(d.pages))) writeFileSync(`${OUT}/raw/${cupId}.json`, JSON.stringify(await withSeeding(raw, portalen?.deadline)));
  return raw;
}

// Whether any match in an event's draw has been played (has a winner)
const anyPlayed = (pages) =>
  pages.some((p) => (p.renderMethod === 3 ? p.data[2][0] : p.renderMethod === 4 ? p.data[2].flatMap(([, [list]]) => list) : []).some((m) => m[5] === 1 || m[5] === 2));

// An event's entries in a locked analysis, in the order of `entries` (the same players, by id or
// name), with the locked event; null if they aren't the same entries
const samePlayer = (a, b) => (a.id && a.id === b.id) || normalize(a.name) === normalize(b.name);
function lockedEntries(lock, className, discipline, entries) {
  const event = lock.events.find((e) => e.className === className && e.discipline === discipline);
  if (!event || event.entries.length !== entries.length) return null;
  const left = [...event.entries];
  const was = entries.map((e) => {
    const i = left.findIndex((x) => x.players.length === e.players.length && x.players.every((p) => e.players.some((q) => samePlayer(p, q))));
    return i === -1 ? null : left.splice(i, 1)[0];
  });
  return was.includes(null) ? null : { event, was };
}
// A locked entry's draw luck (without withdrawals, added again on top)
const drawLuck = ({ draw, withdrawals, ...luck }) => ({ ...luck, score: draw ?? luck.score });

// An event's knockout stages for the site's bracket (/tournaments/<id>/<class>/<pool>/bracket), the main one first.
// A match's result for the site (the bracket's and the groups' matches): the winner (1 or 2; 0 not played yet), the sets
// from side 1 (none for a walkover), `walkover`, and `chance`: side 1's chance from the ratings (the analysis's, so a
// locked event's from before the start) when both entries (`a`, `b`) are known, also once played (the upsets)
function matchResult(winner, score, a, b, chanceOf) {
  const walkover = /w\.?\s*o/i.test(score ?? "");
  return {
    winner: winner ?? 0,
    sets: walkover ? [] : [...(score ?? "").matchAll(/(\d+)\s*[/-]\s*(\d+)/g)].map(([, x, y]) => [+x, +y]),
    walkover,
    chance: a !== undefined && a !== null && b !== undefined && b !== null ? round(chanceOf(a, b)) : null,
  };
}

// Each group's matches in Cup2000's order, with their results so far: both sides' entries, and matchResult's. Rebuilt
// from the draw on every run, as the bracket, so the results come in while the groups are played.
function groupMatchesOf(group, played, chanceOf) {
  return group.matches.map(([a, b, no]) => ({ no, sides: [a, b], ...matchResult(played.winners[no], played.scores[no], a, b, chanceOf) }));
}

// Each stage's matches from its final down, in draw order (a match before its feeders, side 1's feeders before side
// 2's, so each round lists its matches top to bottom), then any not leading to the final (a play-off for third,
// `third`). Each match: its round (0 the final, 1 the semi-finals and so on; null outside the tree), its sides, `from`:
// the match each side comes from (its winner; null for one that starts here), the winner (1 or 2; 0 not played yet), the sets from side 1 (none for a walkover) and `chance`: side 1's chance from the
// ratings (the analysis's, so a locked event's from before the start), when both entries are known, also once played
// (the upsets). A side is { entry } where the draw names it, else where it comes from: { group (its number), rank },
// { bestOfRank }, { winnerOf } or { loserOf } (a match number); null for a bye. Rebuilt from the draw on every run,
// so the results come in during the tournament.
function bracketOf(event, chanceOf) {
  const stages = [...event.stages.filter((s) => s.main), ...event.stages.filter((s) => !s.main)];
  return stages.map((stage) => {
    const { level, finalNo, thirdNo } = stageLevels(stage);
    const byNo = new Map(stage.matches.map((m) => [m.no, m]));
    const tree = [];
    const visit = (no) => {
      const m = byNo.get(no);
      if (!m || tree.includes(m)) return;
      tree.push(m);
      for (const src of m.sides) if (src?.winnerOf !== undefined) visit(src.winnerOf);
    };
    if (finalNo !== null) visit(finalNo);
    const side = (src, at) =>
      at !== null ? { entry: at } : !src ? null : src.slot !== undefined ? { entry: src.slot } : src.group !== undefined ? { group: event.groups[src.group]?.number ?? src.group + 1, rank: src.rank } : src;
    const match = (m) => {
      const sides = m.sides.map((src, i) => side(src, m.at?.[i] ?? null));
      const [a, b] = sides.map((s) => s?.entry);
      return {
        no: m.no,
        round: level.get(m.no) ?? null,
        ...(m.no === thirdNo ? { third: true } : {}),
        sides,
        // The match each side comes from (its winner), also once the side names the player: the tree's lines
        from: m.sides.map((src) => src?.winnerOf ?? null),
        ...matchResult(m.winner, m.score, a, b, chanceOf),
      };
    };
    return { title: stage.title, main: stage.main, places: stage.places ?? null, matches: [...tree, ...stage.matches.filter((m) => !tree.includes(m))].map(match) };
  });
}

function analyse({ cupId, portalenId, fetchedAt, info, draws, seeding = null }, previous = null) {
  const unmatched = [];
  const day = info.startDate ?? today;
  // Started: locked to the analysis before (see "Locked at the start" above), or from now on
  const started = (info.startDate && today > info.startDate) || draws.some((d) => anyPlayed(d.pages));
  // An analysis on an earlier rating scale (R.RATING_SCALE) is done again, with the ratings at the
  // time on the current scale, keeping the day it was locked
  const lock = started && previous?.ratingScale === R.RATING_SCALE ? previous : null;
  const lockedOn = !started ? null : previous ? (previous.lockedOn ?? previous.analysedOn ?? previous.fetchedAt.slice(0, 10)) : today;
  const lists = [...info.lists, ...resultLists(portalenId)];
  const events = [];
  for (const d of draws) {
    const parsed = parseEvent(d.pages);
    // No draw yet, or nothing to play (a single entry)
    if (!parsed || parsed.entries.length < 2) continue;
    const { event, results } = parsed;
    // A second group stage (Ålesundsvippen 2026's SEN C men's singles: the three group winners in a final group, not
    // a knockout) can't be simulated: the event is left out, the rest of the tournament kept
    const grouped = event.groups.flatMap((g) => g.slots);
    if (new Set(grouped).size !== grouped.length) {
      console.error(`  ${d.className} ${EVENTS[d.e]?.discipline ?? d.e}: entries in two group stages, left out (not supported)`);
      continue;
    }
    // An X class's stages decide places also when their titles don't say so ("Semi-/Finale",
    // "Sluttspill 2"): the main knockout 1–4, then each further stage the next two
    if (/\sX$/.test(d.className) && event.stages.length > 1) {
      let next = 1;
      for (const st of [...event.stages.filter((x) => x.main), ...event.stages.filter((x) => !x.main)]) {
        const size = st.main ? 4 : 2;
        st.places ??= [next, next + size - 1];
        next = st.places[1] + 1;
      }
    }
    const { pool, discipline, heading } = EVENTS[d.e];
    const level = R.tournamentLevel(d.className);
    const eventList = lists.filter((l) => l.className === d.className && l.heading === heading).flatMap((l) => l.entries);
    const identified = parsed.entries.map(({ names }) => {
      const players = names.map((s, i) => {
        const p = parsePlayer(s);
        const { id, source } = identify(p, eventList, lists.flatMap((l) => l.entries));
        if (!id) unmatched.push(`${d.className} ${heading}: ${s}`);
        // Mixed doubles pairs are listed man first, as on badmintonportalen
        const male = pool === "men" || pool === "mensDoubles" || (pool === "mixedDoubles" && i === 0);
        const player = id ? (rated[pool].get(id) ?? rated.men.get(id) ?? rated.women.get(id) ?? rated.mensDoubles.get(id) ?? rated.womensDoubles.get(id) ?? rated.mixedDoubles.get(id)) : null;
        return { id, name: tidyName(player?.name ?? p.name), club: p.club, matchedBy: source, ...ratingOf(id, pool, level, male, day, p.club) };
      });
      return { players, rating: Math.round(R.sideRating(players.map((p) => p.rating))) };
    });
    const locked = lock ? lockedEntries(lock, d.className, discipline, identified) : null;
    if (lock && !locked) console.error(`${info.name ?? cupId}, ${d.className} ${heading}: the entries changed after the start, analysed again`);
    const was = locked?.was;
    const entries = was ? was.map(({ players, rating }) => ({ players, rating })) : identified;
    const ratings = entries.map((e) => e.rating);
    // How uncertain each entry's level is: a newcomer's spread (a pair's: its players' together, as its rating is their
    // average); 0 for ratings, and in a locked event from before spreads
    const spreads = entries.map((e) => entrySpread(e.players));
    const chanceOf = (a, b) => spreadChance(ratings[a], ratings[b], pool, spreads[a], spreads[b]);
    const official = was
      ? { seeds: locked.event.seededBy === "ranking" ? locked.event.seeds.map((s) => was.indexOf(locked.event.entries[s])) : null, points: was.map((x) => x.points) }
      : officialSeeds(seeding, d.className, pool, event, entries);
    const seeds = was
      ? locked.event.seeds.map((s) => was.indexOf(locked.event.entries[s]))
      : (official.seeds ?? [...ratings.keys()].sort((a, b) => ratings[b] - ratings[a]).slice(0, seedCount(event)));
    const actual = was ? was.map((x) => x.actual) : simulate(event, ratings, { pool, runs: RUNS, seed: 1, spreads });
    const fair = was ? was.map((x) => x.fair) : simulate(event, ratings, { pool, runs: RUNS, redraw: true, seeding: seeds, seed: 2, spreads });
    const forced = results ?? portalenResults(portalenId, d.className, discipline, event, entries);
    let outcome = forced ? simulate(event, ratings, { pool, runs: 1, forced }) : null;
    // Withdrawals (played draws): entries that lost by walkover are out from that match on. The
    // chances with them out, with the actual draw and with a fair one, give the luck including them.
    const withdrawn = new Map(results?.withdrawals ?? []);
    const after = withdrawn.size ? simulate(event, ratings, { pool, runs: RUNS, seed: 3, withdrawn, spreads }) : null;
    const fairAfter = withdrawn.size ? simulate(event, ratings, { pool, runs: RUNS, redraw: true, seeding: seeds, seed: 4, withdrawn, spreads }) : null;
    // EloStonk's expectation (site/elostonk.mjs): with only those who withdrew before playing a match out, so a walkover
    // through the draw isn't doing better than expected, while beating someone who withdrew injured mid-way still is
    const early = new Map([...withdrawn].filter(([slot]) => !results?.played?.includes(slot)));
    const afterEarly = early.size ? simulate(event, ratings, { pool, runs: RUNS, seed: 5, withdrawn: early, spreads }) : null;
    // Results from badmintonportalen count only if they decide the event (someone won it)
    if (outcome && !results && !outcome.some((o) => o.win === 1)) outcome = null;
    const groupOf = new Map(event.groups.flatMap((g, gi) => g.slots.map((s) => [s, gi])));
    // A single group (everyone plays everyone) or just two entries (one match): no draw luck
    const singleGroup = event.groups.length === 1 && !event.stages.length;
    const noLuck = singleGroup || entries.length <= 2;
    const placement = actual.every((a) => a.place !== null);
    const main = event.stages.find((s) => s.main);
    const sources = (main?.matches ?? []).flatMap((m) => m.sides).filter(Boolean);
    events.push({
      className: d.className,
      discipline,
      pool,
      title: parsed.title,
      // The seeds, best first: by the official ranking points, or by rating where there's no list
      seeds,
      seededBy: official.seeds ? "ranking" : "rating",
      groups: event.groups.map((g) => ({
        name: g.name,
        number: g.number,
        entries: g.slots,
        rating: Math.round(g.slots.reduce((s, e) => s + ratings[e], 0) / g.slots.length),
        // Its matches and their results so far (groupMatchesOf)
        matches: groupMatchesOf(g, parsed.played, chanceOf),
      })),
      knockout: event.stages.length > 0,
      stages: event.stages.map((s) => ({ title: s.title, main: s.main, places: s.places })),
      // The knockout's matches, for the bracket view (bracketOf)
      ...(event.stages.length ? { bracket: bracketOf(event, chanceOf) } : {}),
      maxRounds: maxRounds(event),
      singleGroup,
      noLuck,
      // Every entry gets a placement (the X classes): luck is measured in places
      placement,
      // Who goes from the groups to the main knockout, from the draw: group places, and the best
      // of a place over all groups (e.g. the best runner-up)
      advance: {
        ranks: [...new Set(sources.filter((x) => x.rank).map((x) => x.rank))].sort(),
        best: [...new Set(sources.filter((x) => x.bestOfRank).map((x) => x.bestOfRank))].sort(),
      },
      played: !!outcome,
      // The main knockout's final once the event is played on Cup2000: the winner's and the runner-up's
      // entries, and the score from the winner's side (null without a final, or with the results
      // from badmintonportalen)
      final: results && outcome ? parsed.final : null,
      // Played: the rating each of the winner's players gained or lost in the tournament's week
      // (their rating at the end of the week of the last day minus the one before; null for a
      // player without a rating before, marked ≈). Both from the current rating history, not the
      // locked rating: that one stays as it was at the start, so a later recalculation of the
      // history (a rating rule changed, older tournaments added) would count as a change
      winnerRatingChange: (() => {
        const w = outcome?.findIndex((o) => o.win === 1) ?? -1;
        if (w < 0) return null;
        return entries[w].players.map((p) => {
          const before = p.estimated ? null : ratingBefore(p.id, pool, day)?.rating ?? null;
          const after = before === null ? null : ratingAfter(p.id, pool, info.endDate ?? day);
          return after === null ? null : Math.round(after - before);
        });
      })(),
      entries: entries.map((e, i) => {
        let luck = null;
        if (!noLuck && was?.[i].luck) luck = drawLuck(was[i].luck);
        else if (!noLuck) {
          luck = rounded(Object.fromEntries(["wins", "groupWin", "knockout", "win", "progress"].map((k) => [k, actual[i][k] - fair[i][k]])));
          // Placement: lower is better, so luck is the fair placement minus the actual one
          if (placement) luck.place = round(fair[i].place - actual[i].place);
          // The event's luck measure: places when everyone is placed, else rounds
          luck.score = luck.place ?? luck.progress;
        }
        // With withdrawals: the luck including them, and the part they make
        if (luck && after) {
          const total = placement ? fairAfter[i].place - after[i].place : after[i].progress - fairAfter[i].progress;
          luck.draw = luck.score;
          luck.withdrawals = round(total - luck.score);
          luck.score = round(total);
        }
        return {
          ...e,
          points: official.points[i],
          group: groupOf.has(i) ? event.groups[groupOf.get(i)].number : null,
          actual: rounded(actual[i]),
          fair: rounded(fair[i]),
          luck,
          // What happened: rounds, placement, reaching the knockout and winning
          result: outcome ? rounded(outcome[i]) : null,
          // With withdrawals: the expectation with the actual draw once they're out, and whether this entry withdrew
          after: after ? rounded(after[i]) : null,
          fairAfter: fairAfter ? rounded(fairAfter[i]) : null,
          // EloStonk's expectation, with only those who withdrew before playing out (null without any: then actual)
          early: afterEarly ? rounded(afterEarly[i]) : null,
          withdrew: withdrawn.has(i),
        };
      }),
      unknownPlaceholders: parsed.unknownPlaceholders,
    });
  }
  const name = info.name ?? draws[0]?.title ?? `Cup2000 ${cupId}`;
  // Not played: the draw stands, without results
  const cancelled = CANCELLED[portalenId] ?? (/avlyst/i.test(name) ? "cancelled" : null);
  // Results missing: once a played tournament has ended, its events without results on Cup2000 (not every
  // match decided) nor any match on badmintonportalen; they're fetched again (late results, cup2000-results.mjs)
  const onPortalen = portalenEvents(portalenId);
  const over = !cancelled && !!info.endDate && info.endDate < today;
  for (const e of events) e.resultsMissing = over && !e.played && !onPortalen.has(`${e.className}|${e.discipline}`);
  return {
    cup2000Id: cupId,
    portalenId,
    name,
    cancelled,
    startDate: info.startDate,
    endDate: info.endDate,
    // The registration deadline and the ranking list the seeds are from
    deadline: seeding?.deadline ?? null,
    rankingVersion: seeding?.version ?? null,
    fetchedAt,
    // The day of this analysis, and once the tournament has started, of the one its numbers are from
    analysedOn: today,
    lockedOn,
    ratingScale: R.RATING_SCALE,
    runs: RUNS,
    events,
    evaluation: evaluate(events),
    unmatched,
  };
}

// How the predictions turned out, over the played events: who won against the predicted chances
// (the favourite's share of wins, the winners' predicted chance and the log loss), and whether the
// draw luck showed in the results: per entry, its result minus its fair-draw expectation against
// its luck (in rounds, or places in placement events). If luck is real, the results lean the same
// way: the slope of that regression (through zero) is about 1.
function evaluate(events) {
  const played = events.filter((e) => e.played);
  const winners = [];
  const luckRows = { rounds: [], places: [] };
  for (const e of played) {
    const champion = e.entries.find((x) => x.result.win === 1);
    if (champion) {
      const chances = e.entries.map((x) => x.actual.win);
      const favourite = Math.max(...chances);
      winners.push({ chance: champion.actual.win, favourite: champion.actual.win === favourite, favouriteChance: favourite, entries: e.entries.length });
    }
    if (e.noLuck ?? e.singleGroup) continue;
    for (const x of e.entries) {
      if (x.withdrew) continue;
      if (e.placement) luckRows.places.push([x.luck.place, x.fair.place - x.result.place]);
      else luckRows.rounds.push([x.luck.progress, x.result.progress - x.fair.progress]);
    }
  }
  const sums = (rows) => ({
    n: rows.length,
    xx: round(rows.reduce((s, [x]) => s + x * x, 0)),
    xy: round(rows.reduce((s, [x, y]) => s + x * y, 0)),
    yy: round(rows.reduce((s, [, y]) => s + y * y, 0)),
  });
  return {
    events: played.length,
    winners: winners.length,
    favouritesWon: winners.filter((w) => w.favourite).length,
    favouritesExpected: round(winners.reduce((s, w) => s + w.favouriteChance, 0), 2),
    winnerChance: round(winners.reduce((s, w) => s + w.chance, 0), 3),
    logLoss: round(winners.reduce((s, w) => s - Math.log(Math.max(w.chance, 1 / RUNS)), 0), 3),
    luck: { rounds: sums(luckRows.rounds), places: sums(luckRows.places) },
  };
}

// A tournament whose page doesn't link to its draw: the Cup2000 tournament (data/tournaments.json,
// list-organisers.mjs) starting the same day whose name or organiser has the organising club's
// name in it ("Frogner: Frognerhøna" and "Frognerhøna 2026"), if there is exactly one. Cancelled
// tournaments ("AVLYST") are left out.
function findCup2000(info, title) {
  const file = `${DIR}data/tournaments.json`;
  if (!info.startDate || !existsSync(file) || /avlyst/i.test(title)) return null;
  const words = (s) => new Set(normalize(s).split(" ").filter((w) => w.length >= 3 && !/^\d+$/.test(w) && !["open", "cup", "cupen", "ranking", "badminton", "badmintonklubb"].includes(w)));
  const ours = words(title.split(":")[0]);
  const iso = (d) => d.split("/").reverse().join("-");
  const found = Object.values(JSON.parse(readFileSync(file, "utf8")))
    .filter(Boolean)
    .filter((t) => iso(t.date.split(" - ")[0].trim()) === info.startDate)
    .filter((t) => [...words(`${t.name} ${t.organiser}`)].some((w) => ours.has(w)));
  return found.length === 1 ? found[0].tournamentId : null;
}

// The organising club's name in Cup2000's list of tournaments (data/tournaments.json,
// list-organisers.mjs: "Haugerud IF-Badminton"), or null when it isn't there
let cup2000List = null;
function organiserOf(cupId) {
  const file = `${DIR}data/tournaments.json`;
  cup2000List ??= existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {};
  return cup2000List[cupId]?.organiser?.replace(/\s+/g, " ").trim() || null;
}

// ---- CLI ----

const arg = (name) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : null);
mkdirSync(`${OUT}/raw`, { recursive: true });
const offline = process.argv.includes("--offline");
// Only download the draws (into data/upcoming/raw), without analysing them: the nightly workflow
// fetches everything first, to see whether anything is new, and analyses later (--offline) if so
const fetchOnly = process.argv.includes("--fetch-only");
const refetch = process.argv.includes("--refetch");
const unlock = process.argv.includes("--unlock");
// With --season: only the tournaments starting on or after this day
const from = arg("--from");
if (from && (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !arg("--season"))) throw new Error("--from takes a day (YYYY-MM-DD), with --season");
// This season's first day (1 July): tournaments that ended before it are of a finished season
const season = +seasonId(today).slice(3);
const seasonStart = `${season}-07-01`;
const savedRaw = (cupId) => (existsSync(`${OUT}/raw/${cupId}.json`) ? JSON.parse(readFileSync(`${OUT}/raw/${cupId}.json`, "utf8")) : null);

// Moved draws: a tournament whose page on badmintonportalen links to another Cup2000 tournament than
// before (Stavanger Open 2026, Nov 2026: its organiser moved the draw from 8307 to 10984 and deleted
// 8307) was saved under both ids, so it had two pages, and its matches would have been rated twice
// while it's played (cup2000-results.mjs). Only the draw fetched last is kept: the others' saved
// draw and analysis are deleted (from the raw bucket too: the workflow syncs data/upcoming), and
// their ids kept in data/upcoming-moved.json (old id → the one kept), so their pages send visitors
// on (export.mjs: tournaments/moved.json).
const MOVED = `${DIR}data/upcoming-moved.json`;
function dropMovedDraws() {
  const byPortalen = new Map(); // badmintonportalen id → [{ cupId, fetchedAt }], newest first
  for (const f of readdirSync(`${OUT}/raw`).filter((f) => f.endsWith(".json"))) {
    const { cupId, portalenId, fetchedAt } = JSON.parse(readFileSync(`${OUT}/raw/${f}`, "utf8"));
    if (portalenId) byPortalen.set(portalenId, [...(byPortalen.get(portalenId) ?? []), { cupId, fetchedAt }]);
  }
  const moved = existsSync(MOVED) ? JSON.parse(readFileSync(MOVED, "utf8")) : {};
  let changed = false;
  for (const draws of byPortalen.values()) {
    if (draws.length < 2) continue;
    const [kept, ...older] = draws.sort((a, b) => b.fetchedAt.localeCompare(a.fetchedAt));
    for (const { cupId } of older) {
      rmSync(`${OUT}/raw/${cupId}.json`, { force: true });
      rmSync(`${OUT}/${cupId}.json`, { force: true });
      // (an id that moved before goes straight to the one kept)
      for (const [from, to] of Object.entries(moved)) if (to === cupId) moved[from] = kept.cupId;
      moved[cupId] = kept.cupId;
      // (a draw moved back to its old id: that id has its page again)
      delete moved[kept.cupId];
      changed = true;
      console.error(`Cup2000 ${cupId}: its tournament's draw moved to ${kept.cupId}, deleted`);
    }
  }
  if (changed) writeFileSync(MOVED, JSON.stringify(moved, null, 1));
}
dropMovedDraws();

let targets = [];
if (!offline) {
  const seasons = arg("--season") ? [`200${arg("--season")}`] : [...new Set([seasonId(today), seasonId(addDays(today, 60))])];
  const plan = (await Promise.all(seasons.map(seasonPlan))).flat();
  if (arg("--portalen")) {
    const t = plan.find((t) => t.tournamentId === +arg("--portalen"));
    if (!t) throw new Error(`Tournament ${arg("--portalen")} is not in the season plan`);
    targets = [{ portalen: t, cup2000: arg("--cup2000") ? +arg("--cup2000") : null }];
  } else {
    // A season: every tournament whose registration has closed; else those that closed in the last
    // 45 days and aren't over yet or ended in the last week, and the finished ones still missing
    // results (late results: asked again nightly for RECHECK_DAYS after they ended, then in the weekly
    // --season rescan; cup2000-results.mjs)
    const weekly = !!arg("--season");
    const lateResults = new Set(
      [...analysesByPortalen().values()].filter((a) => recheckDue(a.endDate, weekly) && missingResults(a).length).map((a) => a.portalenId),
    );
    // (--from: the registration closes days or weeks before the start, so one that closed long before can't start after it)
    const candidates = plan.filter(
      (t) => t.deadline <= today && (weekly || t.deadline >= addDays(today, -45) || lateResults.has(t.tournamentId)) && (!from || t.deadline >= addDays(from, -60)),
    );
    for (const t of candidates) {
      const info = await entryList(t.classId);
      const missing = lateResults.has(t.tournamentId);
      // Not a season: the ones not over yet, and the ones that ended in the last week (fetched once
      // more after they ended, for the final results; after that the saved draw is used, below)
      if (!info.endDate || (!weekly && !missing && info.endDate < addDays(today, -7))) continue;
      if (from && (info.startDate ?? info.endDate) < from) continue;
      if (arg("--cup2000") && info.cup2000Id !== +arg("--cup2000")) continue;
      if (!info.cup2000Id) info.cup2000Id = findCup2000(info, t.title);
      if (!info.cup2000Id) {
        console.error(`${t.title}: no Cup2000 link, skipped`);
        continue;
      }
      // A finished tournament already fetched after it ended has nothing new, unless results are missing
      const saved = savedRaw(info.cup2000Id);
      // (its seeding added if it was saved without one)
      if (!refetch && !missing && saved && info.endDate < today && saved.fetchedAt.slice(0, 10) > info.endDate) targets.push({ raw: saved, deadline: t.deadline });
      else {
        if (missing) console.error(`${t.title}: results missing, fetched again`);
        targets.push({ portalen: t, cup2000: info.cup2000Id });
      }
    }
    if (arg("--cup2000") && !targets.length) {
      console.error(`Cup2000 ${arg("--cup2000")} isn't linked from a tournament in the season plan: players are matched by name only`);
      targets = [{ cup2000: +arg("--cup2000") }];
    }
  }
} else {
  // A finished season's tournament (backfilled with --season … --from …) is analysed once and then left as it is,
  // so earlier seasons don't add to every night's run: unless it's on an earlier rating scale, or with --all/--unlock
  const all = process.argv.includes("--all") || unlock;
  const finished = (f) => {
    if (all || !existsSync(`${OUT}/${f}`)) return false;
    const a = JSON.parse(readFileSync(`${OUT}/${f}`, "utf8"));
    return !!a.endDate && a.endDate < seasonStart && a.ratingScale === R.RATING_SCALE;
  };
  const files = readdirSync(`${OUT}/raw`).filter((f) => f.endsWith(".json"));
  const kept = files.filter(finished);
  if (kept.length) console.error(`${kept.length} tournaments of finished seasons kept as they are (--all analyses them again)`);
  targets = files.filter((f) => !kept.includes(f)).map((f) => ({ raw: JSON.parse(readFileSync(`${OUT}/raw/${f}`, "utf8")) }));
}

for (const target of targets) {
  const label = target.raw?.info.name ?? target.portalen?.title ?? `Cup2000 ${target.cup2000}`;
  try {
    const raw = target.raw ?? (await fetchRaw(target));
    // A saved draw: its seeding lists fetched if missing, and its seeding added if it has none
    if (target.raw && !offline) {
      const had = JSON.stringify(raw.seeding ?? null);
      await withSeeding(raw, target.deadline);
      if (JSON.stringify(raw.seeding ?? null) !== had) writeFileSync(`${OUT}/raw/${raw.cupId}.json`, JSON.stringify(raw));
    }
    if (fetchOnly) {
      if (!target.raw) console.error(`${label}: fetched`);
      continue;
    }
    if (!raw.draws?.[0]?.pages) {
      console.error(`${label}: saved in an older format, run again without --offline`);
      continue;
    }
    // The last analysis, to keep a started tournament's numbers (unless --unlock)
    const file = `${OUT}/${raw.cupId}.json`;
    const t = analyse(raw, !unlock && existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : null);
    if (!t.events.length) {
      console.error(`${label}: no draw published yet`);
      continue;
    }
    writeFileSync(`${OUT}/${t.cup2000Id}.json`, JSON.stringify({ ...t, organiser: organiserOf(t.cup2000Id) }));
    const entries = t.events.reduce((s, e) => s + e.entries.length, 0);
    const ev = t.evaluation;
    console.error(
      `${label} (${t.startDate}): ${t.events.length} events, ${entries} entries, ${t.unmatched.length} players not identified` +
        (ev.events ? `; played: ${ev.events} events, favourite won ${ev.favouritesWon} of ${ev.winners} (expected ${ev.favouritesExpected})` : "")
    );
    const unknown = [...new Set(t.events.flatMap((e) => e.unknownPlaceholders))];
    if (unknown.length) console.error(`  unknown placeholders: ${unknown.join("; ")}`);
    for (const u of t.unmatched.slice(0, 5)) console.error(`  not identified: ${u}`);
  } catch (err) {
    console.error(`${label}: FAILED ${err.stack}`);
  }
}
// (a draw just fetched may have moved: its old id is still saved)
if (!offline) dropMovedDraws();

// Organisers: Cup2000's list of tournaments (data/tournaments.json) is built by list-organisers.mjs, run
// by hand, so a tournament newer than its last scan isn't in it (or is null: its id was empty then).
// Each tournament with a draw here that the list lacks is looked up on Cup2000 (once: two requests),
// so its file gets its organiser and the Studio its club and hall (web/scripts/import-tournaments.mts).
if (!offline) {
  const file = `${DIR}data/tournaments.json`;
  const list = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {};
  const ids = new Set([
    ...targets.map((t) => t.raw?.cupId ?? t.cup2000 ?? null),
    ...readdirSync(OUT).filter((f) => f.endsWith(".json")).map((f) => +f.replace(".json", "")),
  ]);
  let added = 0;
  for (const id of ids) {
    if (!id || list[id]) continue;
    try {
      const info = await fetchTournamentInfo(id);
      if (!info) continue;
      list[id] = { ...info, html: undefined };
      added++;
      console.error(`Cup2000 ${id}: organiser ${info.organiser || "(none given)"}`);
    } catch (err) {
      console.error(`Cup2000 ${id}: organiser not fetched (${err.message}), tried again next run`);
    }
  }
  if (added) {
    writeFileSync(file, JSON.stringify(list));
    cup2000List = null; // organiserOf reads it again, for the list of tournaments below
  }
}

if (fetchOnly) process.exit(0);

// The list of tournaments, newest first, and this season's evaluation summed over its tournaments (below). A file
// without its organiser (analysed before organisers were kept, or before Cup2000's list had it) gets
// it once the list has it: played tournaments aren't analysed again
// The watch on the newcomer estimates (NEWCOMER in draw-sim.mjs): this season's played matches between a newcomer (an
// estimated rating) and a rated entry, how many the newcomers were expected to win against how many they won, in the
// run's log. Off by more than chance allows (as printed; a newcomer's matches go together, winsSpread): run
// tools/fit-newcomers.mjs.
const newcomers = { matches: 0, predicted: 0, won: 0, variance: 0 };
function countNewcomers(events) {
  for (const e of events) {
    const estimated = e.entries.map((x) => x.players.some((p) => p.estimated));
    const played = new Map(); // newcomer entry -> { opponents' ratings, wins }
    const matches = [...(e.groups ?? []).flatMap((g) => g.matches ?? []), ...(e.bracket ?? []).flatMap((s) => s.matches)];
    for (const m of matches) {
      if (m.chance === null || m.walkover || !(m.winner === 1 || m.winner === 2)) continue;
      const [a, b] = m.sides.map((x) => (typeof x === "number" ? x : x?.entry));
      if (a === undefined || b === undefined || estimated[a] === estimated[b]) continue;
      const [mine, theirs, side] = estimated[a] ? [a, b, 1] : [b, a, 2];
      if (!played.has(mine)) played.set(mine, { opponents: [], wins: 0 });
      played.get(mine).opponents.push(e.entries[theirs].rating);
      played.get(mine).wins += m.winner === side ? 1 : 0;
    }
    for (const [i, { opponents, wins }] of played) {
      const { mean, variance } = winsSpread(e.entries[i].rating, entrySpread(e.entries[i].players), opponents, e.pool);
      newcomers.matches += opponents.length;
      newcomers.predicted += mean;
      newcomers.won += wins;
      newcomers.variance += variance;
    }
  }
}

const tournaments = readdirSync(OUT)
  .filter((f) => f.endsWith(".json"))
  .map((f) => {
    const t = JSON.parse(readFileSync(`${OUT}/${f}`, "utf8"));
    const organiser = t.organiser ?? organiserOf(t.cup2000Id);
    if ("organiser" in t && organiser === t.organiser) return t;
    const updated = { ...t, organiser };
    writeFileSync(`${OUT}/${f}`, JSON.stringify(updated));
    return updated;
  })
  .map((t) => {
    if (t.startDate >= seasonStart) countNewcomers(t.events);
    return t;
  })
  .map(({ events, unmatched, ...t }) => ({
    ...t,
    events: events.length,
    // Entries across the events (a pair is one, a player in three events three): kept for the site deployed before
    // participants, which the list shows instead
    entries: events.reduce((s, e) => s + e.entries.length, 0),
    // The players in the tournament, each once however many events they're in (by id; one not found, by name and club)
    participants: new Set(events.flatMap((e) => e.entries.flatMap((x) => x.players.map((p) => p.id ?? `${p.name}|${p.club ?? ""}`)))).size,
    played: events.filter((e) => e.played).length,
    // Events still without results after the tournament ended (none in analyses from before this was kept)
    missing: events.filter((e) => e.resultsMissing).length,
  }))
  .sort((a, b) => (b.startDate ?? "").localeCompare(a.startDate ?? ""));
// The season's evaluation: this season's tournaments only (from 1 July), as the site calls it this season's; earlier
// seasons' tournaments (--season 2025 --from …) don't count
const total = { events: 0, winners: 0, favouritesWon: 0, favouritesExpected: 0, winnerChance: 0, logLoss: 0, luck: { rounds: { n: 0, xx: 0, xy: 0, yy: 0 }, places: { n: 0, xx: 0, xy: 0, yy: 0 } } };
for (const { evaluation: ev, startDate } of tournaments) {
  if (!ev || !startDate || startDate < seasonStart) continue;
  for (const k of ["events", "winners", "favouritesWon", "favouritesExpected", "winnerChance", "logLoss"]) total[k] = round(total[k] + ev[k], 3);
  for (const m of ["rounds", "places"]) for (const k of ["n", "xx", "xy", "yy"]) total.luck[m][k] = round(total.luck[m][k] + ev.luck[m][k], 3);
}
if (newcomers.matches) {
  const pct = (x) => `${((100 * x) / newcomers.matches).toFixed(1)}%`;
  console.log(`Newcomers this season: ${newcomers.matches} matches against rated players, predicted to win ${pct(newcomers.predicted)}, won ${pct(newcomers.won)} (chance allows ±${pct(2 * Math.sqrt(newcomers.variance))})`);
}
writeFileSync(`${DIR}data/upcoming.json`, JSON.stringify({ generatedAt: new Date().toISOString(), season, evaluation: total, tournaments }, null, 1));
