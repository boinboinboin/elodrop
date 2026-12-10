// Bar chart race data for the combined rankings, the juniors (U19) and the strongest clubs, week by week:
// node export-races.mjs  (writes pipeline/data/racing/races/<race>.json; then prepare.mjs)
//
// The six ranking lists' races come from the weekly ranks rate.mjs saves (export-top10.mjs). These lists are saved
// for the current week only, so this rates every match again with the pipeline's own functions and ranks each week
// as rate.mjs does for its weekly ranks and club history: the players active at the end of the week (played within 12
// months, Covid-adjusted), ranked in a pool by gender (mixed doubles: men and women separately), in ranking order.
// - combined: combinedRanking of those, a discipline not ranked in counting with the rating from when it was last
//   played as an adult (as the current combined ranking does)
// - u19: the rankings of everyone (every match rated) with the juniors only, as the site's "U19 only" switch: the
//   six lists and the combined ranking, of those under 19 in the season by birth year (so the oldest drop out each July)
// - clubs: each club's strength from its active players that week (clubStrength, every club, also those since
//   closed), and the combined score of the clubs listed in all five pools
// The players' weekly ranks are checked against rate.mjs's (data/history) and the club strengths against its club
// history (data/club-history): run rate.mjs first, on the same data.
import { mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { byRanking, clubStrength, collectGames, combinedRanking, computeRatings, replacementRating } from "../pipeline/rating/rate.mjs";
import * as R from "../pipeline/rating/rules.mjs";
import { fillFromMerged } from "../pipeline/rating/same-players.mjs";
import { PIPELINE } from "../pipeline/paths.mjs";

const OUT = `${PIPELINE}data/racing/races`;
const read = (f) => JSON.parse(readFileSync(`${PIPELINE}data/${f}`, "utf8"));
const JUNIOR_AGE = 19;
// Values kept per week for the bars gliding in and out: the top this many of each list
const KEEP = 30;

const DAY = 86400000;
const toTime = (day) => Date.parse(`${day}T00:00:00Z`);
const addDays = (day, n) => new Date(toTime(day) + n * DAY).toISOString().slice(0, 10);
const weekStart = (day) => addDays(day, -((new Date(toTime(day)).getUTCDay() + 6) % 7));
const today = new Date().toISOString().slice(0, 10);

// Gender as rate.mjs decided it (registered, else inferred), from its rankings, which list every player
const genders = new Map();
for (const list of Object.values(read("ratings.json").pools)) for (const p of list) if (p.gender) genders.set(p.id, p.gender);
const genderOf = (id) => genders.get(id) ?? null;
const birthYears = fillFromMerged(read("birth-years.json"));

const t0 = Date.now();
const games = collectGames();
const senior = computeRatings(games).players;
console.log(`rated ${games.length} matches in ${Math.round((Date.now() - t0) / 1000)} s`);

const firstWeek = Object.values(senior).flatMap((map) => [...map.values()].map((p) => p.firstWeek)).sort()[0];
const weekCount = Math.round((toTime(weekStart(today)) - toTime(firstWeek)) / (7 * DAY)) + 1;
const weekIndex = (day) => Math.round((toTime(weekStart(day)) - toTime(firstWeek)) / (7 * DAY));
const weekEnd = (w) => addDays(firstWeek, w * 7 + 6);
const weeks = Array.from({ length: weekCount }, (_, w) => weekEnd(w));
// Covid-adjusted days without playing from the first week to the end of each week (as rate.mjs)
const activityClock = Array.from({ length: weekCount }, (_, w) => R.inactiveDays(firstWeek, addDays(firstWeek, (w + 1) * 7)));
const seasonOf = (day) => (+day.slice(5, 7) >= 7 ? +day.slice(0, 4) : +day.slice(0, 4) - 1);

// Per pool, per week: the active players ranked in the pool by gender, each { p, id, name, rating (exact, to rank
// by), matches, shown (the week's rating, rounded), gender, club (played for) }, as rate.mjs's weekly ranks and club history
function activeByWeek(players) {
  const out = {};
  for (const [pool, map] of Object.entries(players)) {
    const byWeek = Array.from({ length: weekCount }, () => []);
    for (const p of map.values()) {
      const gender = genderOf(p.id);
      if (p.id < 0 || !R.rankedIn(pool, gender)) continue;
      const offset = weekIndex(p.firstWeek);
      const playedWeeks = [...new Set(p.log.map((m) => weekIndex(m.day)))].sort((a, b) => a - b);
      let played = 0;
      let club = 0;
      for (let w = playedWeeks[0]; w < weekCount; w++) {
        while (playedWeeks[played + 1] <= w) played++;
        if (activityClock[w] - activityClock[playedWeeks[played]] > R.RANKING_ACTIVE_DAYS) {
          if (played === playedWeeks.length - 1) break;
          continue;
        }
        const i = w - offset;
        while (p.clubs[club + 1]?.[0] <= i) club++;
        byWeek[w].push({
          p, id: p.id, name: p.name, gender, club: p.clubs[club]?.[1] ?? null,
          rating: p.weeklyExact[i] ?? p.weeklyExact.at(-1) ?? p.rating,
          shown: p.weekly[i] ?? p.weekly.at(-1) ?? Math.round(p.rating),
          matches: p.weeklyMatches[i] ?? p.weeklyMatches.at(-1) ?? p.matches,
        });
      }
    }
    out[pool] = byWeek;
  }
  return out;
}

// A week's ranking of a pool: best first, mixed doubles men and women separately ({ M, K }), else { all }
function rank(pool, list) {
  const sorted = list.slice().sort(byRanking);
  return pool === "mixedDoubles" ? { M: sorted.filter((e) => e.gender === "M"), K: sorted.filter((e) => e.gender === "K") } : { all: sorted };
}

// The races: per race, per week, its list best first as [key, value], kept to the top KEEP
const races = {};
const add = (race, w, list) => ((races[race] ??= Array.from({ length: weekCount }, () => []))[w] = list.slice(0, KEEP));
// What each key is: a player ({ id, pool player objects }) or a club
const playerPools = new Map();
const PLAYER_LISTS = { men: ["men", "all"], women: ["women", "all"], mensDoubles: ["mensDoubles", "all"], womensDoubles: ["womensDoubles", "all"], "mixedDoubles-men": ["mixedDoubles", "M"], "mixedDoubles-women": ["mixedDoubles", "K"] };
const round1 = (x) => Math.round(x * 10) / 10;
const hundredths = (x) => Math.round(x * 100);

// How many of a player's matches (in playing order) were played up to `day`
function logEnd(p, day) {
  let lo = 0;
  for (let hi = p.log.length; lo < hi; ) {
    const mid = (lo + hi) >> 1;
    if (p.log[mid].day <= day) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}
// The last day played up to `day`
function lastPlayedBy(p, day) {
  const end = logEnd(p, day);
  return end ? p.log[end - 1].day : null;
}

// The doubles races of the juniors (u19-*): per race, per week, Map(id -> their most common partner in
// the 12 months up to the week, as [[name, matches]]), for the line races to show; for the week's top PARTNERS_OF
const DOUBLES_LISTS = Object.keys(PLAYER_LISTS).filter((list) => /Doubles/.test(list));
const PARTNERS_SHOWN = 1;
const PARTNERS_OF = 12;
const playerPartners = {};
function partnersOf(p, day) {
  const from = addDays(day, -365);
  const counts = new Map();
  for (let i = logEnd(p, day) - 1; i >= 0 && p.log[i].day > from; i--) {
    const partner = p.log[i].partner;
    if (!partner) continue;
    const key = partner.id ?? partner.name;
    const c = counts.get(key) ?? { name: partner.name, matches: 0, last: i };
    c.matches++;
    counts.set(key, c);
  }
  // Most matches first; equal ones, the latest partner first
  return [...counts.values()].sort((a, b) => b.matches - a.matches || b.last - a.last).slice(0, PARTNERS_SHOWN).map((c) => [c.name, c.matches]);
}
function addPartners(race, w, entries) {
  ((playerPartners[race] ??= [])[w] = new Map(entries.slice(0, PARTNERS_OF).map((e) => [e.id, partnersOf(e.p, weekEnd(w))])));
}

// The weekly ranks, checked against rate.mjs's own (data/history, the files of its latest run)
let checked = 0;
const mismatches = [];
const historyWritten = statSync(`${PIPELINE}data/rank-counts.json`).mtimeMs - 10 * 60000;
const historyOf = new Map();
for (const f of readdirSync(`${PIPELINE}data/history`)) {
  if (statSync(`${PIPELINE}data/history/${f}`).mtimeMs < historyWritten) continue;
  const pools = JSON.parse(readFileSync(`${PIPELINE}data/history/${f}`, "utf8"));
  historyOf.set(+f.replace(".json", ""), Object.fromEntries(Object.entries(pools).map(([pool, h]) => [pool, { offset: weekIndex(h.from), ranks: h.ranks }])));
}

const seniorActive = activeByWeek(senior);
const clubStrengths = {}; // pool -> week -> Map(club -> strength), for the check and the combined score
// pool -> week -> Map(club -> the players or pairs counted, best first, as ids), for the club videos (v2) to show
const clubContributors = {};
// week -> Map(club -> its rank in each pool, as POOL_ORDER), for the clubs in the combined list: the combined v2 video
const POOL_ORDER = ["men", "women", "mensDoubles", "womensDoubles", "mixedDoubles"];
const clubPoolRanks = [];
// The combined player races of the juniors (u19-combined-*): per race, per week, Map(id -> their place in each of their
// three disciplines among the juniors in everyone's lists), for the line races to show ("HS 2 · HD 1 · MD 3"); null
// where not ranked
const COMBINED_LISTS = { M: [["men", "all"], ["mensDoubles", "all"], ["mixedDoubles", "M"]], K: [["women", "all"], ["womensDoubles", "all"], ["mixedDoubles", "K"]] };
const COMBINED_LABELS = { M: ["HS", "HD", "MD"], K: ["DS", "DD", "MD"] };
const playerPoolRanks = {};
function addPoolRanks(race, w, gender, groups, keep, ids) {
  const places = COMBINED_LISTS[gender].map(([pool, group]) => new Map((groups[pool][group] ?? []).filter((e) => keep(e.id)).map((e, i) => [e.id, i + 1])));
  ((playerPoolRanks[race] ??= [])[w] = new Map(ids.map((id) => [id, places.map((m) => m.get(id) ?? null)])));
}
const playerNames = new Map();

for (let w = 0; w < weekCount; w++) {
  const day = weekEnd(w);
  // Seniors: each pool's ranking, the six lists, and the clubs
  const ranked = {};
  const seniorGroups = {};
  const strengths = {};
  for (const [pool, byWeek] of Object.entries(seniorActive)) {
    const groups = (seniorGroups[pool] = rank(pool, byWeek[w]));
    ranked[pool] = Object.values(groups).flat();
    for (const [group, list] of Object.entries(groups)) {
      list.forEach((e, i) => {
        const h = historyOf.get(e.id)?.[pool];
        if (!h?.ranks || w === weekCount - 1) return;
        const expected = h.ranks[w - h.offset];
        checked++;
        if (expected !== i + 1 && mismatches.length < 20) mismatches.push(`${pool} ${group} ${day} ${e.id}: ${i + 1}, rate.mjs ${expected}`);
      });
    }
    // Clubs: members by the week's rating, the places a club can't fill at the lowest of the week's active players
    const shown = byWeek[w].map((e) => ({ id: e.id, name: e.name, club: e.club, rating: e.shown, gender: e.gender }));
    const byClub = Map.groupBy(shown.filter((e) => e.club), (e) => e.club);
    const replacement = replacementRating(pool, shown);
    const list = [];
    const counted = new Map();
    for (const [club, members] of byClub) {
      members.sort((a, b) => b.rating - a.rating);
      const result = clubStrength(pool, members, replacement);
      if (!result) continue;
      list.push([club, Math.round(result.strength)]);
      counted.set(club, result.filled.map((slot) => slot.map((m) => (playerNames.set(m.id, m.name), m.id))));
    }
    ((clubContributors[pool] ??= [])[w] = counted);
    list.sort((a, b) => b[1] - a[1]);
    strengths[pool] = new Map(list);
    ((clubStrengths[pool] ??= [])[w] = strengths[pool]);
    add(`clubs-${pool}`, w, list);
  }
  for (const [list, [pool, group]] of Object.entries(PLAYER_LISTS)) {
    const entries = seniorGroups[pool][group] ?? [];
    for (const e of entries.slice(0, KEEP)) playerPools.set(e.id, { ...playerPools.get(e.id), [pool]: e.p });
    add(list, w, entries.map((e) => [e.id, e.shown]));
  }

  // Combined: the clubs listed in all five pools, by their average standard score (as rate.mjs's club history)
  const pools = Object.keys(strengths);
  const listed = [...strengths.men.keys()].filter((club) => pools.every((pool) => strengths[pool].has(club)));
  if (listed.length >= 2) {
    const scores = new Map(listed.map((club) => [club, 0]));
    for (const pool of pools) {
      const values = listed.map((club) => strengths[pool].get(club));
      const mean = values.reduce((a, b) => a + b, 0) / values.length;
      const sd = Math.sqrt(values.reduce((a, b) => a + (b - mean) ** 2, 0) / values.length) || 1;
      for (const club of listed) scores.set(club, scores.get(club) + (strengths[pool].get(club) - mean) / sd / pools.length);
    }
    add("clubs-combined", w, [...scores].map(([club, s]) => [club, hundredths(s)]).sort((a, b) => b[1] - a[1]));
    // (each pool's strengths are in ranking order)
    const ranksIn = Object.fromEntries(POOL_ORDER.map((pool) => [pool, new Map([...strengths[pool].keys()].map((club, i) => [club, i + 1]))]));
    clubPoolRanks[w] = new Map(listed.map((club) => [club, POOL_ORDER.map((pool) => ranksIn[pool].get(club))]));
  } else add("clubs-combined", w, []);

  // Combined players: a discipline not ranked in counts with its rating from when it was last played as an adult
  const inactiveRating = (pool, id) => {
    const p = senior[pool].get(id);
    const i = p ? w - weekIndex(p.firstWeek) : -1;
    if (i < 0) return null;
    const last = lastPlayedBy(p, day);
    if (!last) return null;
    const age = birthYears[id] ? +last.slice(0, 4) - birthYears[id] : null;
    if (age !== null && age < JUNIOR_AGE) return null;
    return { rating: round1(p.weeklyExact[i] ?? p.weeklyExact.at(-1) ?? p.rating) };
  };
  const forCombined = (lists) => Object.fromEntries(Object.entries(lists).map(([pool, list]) => [pool, list.map((e) => ({ id: e.id, rating: round1(e.rating), gender: e.gender, p: e.p }))]));
  const combined = combinedRanking(forCombined(ranked), inactiveRating);
  for (const [gender, { list }] of Object.entries(combined)) {
    const race = `combined-${gender === "M" ? "men" : "women"}`;
    add(race, w, list.map((e) => [e.id, hundredths(e.score)]));
    for (const e of list.slice(0, KEEP)) for (const x of e.entries) if (x?.p) playerPools.set(e.id, { ...playerPools.get(e.id), [x.p.pool]: x.p });
  }

  // Juniors: born in the season's year minus 18 or later
  const bornFrom = seasonOf(day) - (JUNIOR_AGE - 1);

  // U19 from every match: everyone's lists and combined ranking, the juniors only (their places among the juniors)
  const isU19 = (id) => birthYears[id] >= bornFrom;
  for (const [list, [pool, group]] of Object.entries(PLAYER_LISTS)) {
    const entries = (seniorGroups[pool][group] ?? []).filter((e) => isU19(e.id));
    for (const e of entries.slice(0, KEEP)) playerPools.set(e.id, { ...playerPools.get(e.id), [pool]: e.p });
    add(`u19-${list}`, w, entries.map((e) => [e.id, e.shown]));
    if (DOUBLES_LISTS.includes(list)) addPartners(`u19-${list}`, w, entries);
  }
  for (const [gender, { list }] of Object.entries(combined)) {
    const entries = list.filter((e) => isU19(e.id));
    add(`u19-combined-${gender === "M" ? "men" : "women"}`, w, entries.map((e) => [e.id, hundredths(e.score)]));
    addPoolRanks(`u19-combined-${gender === "M" ? "men" : "women"}`, w, gender, seniorGroups, isU19, entries.slice(0, KEEP).map((e) => e.id));
    for (const e of entries.slice(0, KEEP)) for (const x of e.entries) if (x?.p) playerPools.set(e.id, { ...playerPools.get(e.id), [x.p.pool]: x.p });
  }
}
console.log(`weekly ranks checked against rate.mjs: ${checked}, different: ${mismatches.length}${mismatches.length ? "\n" + mismatches.join("\n") : ""}`);

// The club strengths checked against rate.mjs's club history
let clubChecked = 0;
const clubMismatches = [];
for (const f of readdirSync(`${PIPELINE}data/club-history`)) {
  const h = JSON.parse(readFileSync(`${PIPELINE}data/club-history/${f}`, "utf8"));
  for (const [pool, { from, strength }] of Object.entries(h.pools)) {
    if (pool === "combined") continue;
    const offset = weekIndex(from);
    strength.forEach((s, i) => {
      const w = offset + i;
      if (w >= weekCount - 1) return;
      clubChecked++;
      const mine = clubStrengths[pool][w].get(h.club) ?? null;
      if (mine !== s && clubMismatches.length < 20) clubMismatches.push(`${h.club} ${pool} ${weekEnd(w)}: ${mine}, rate.mjs ${s}`);
    });
  }
}
console.log(`club strengths checked against rate.mjs: ${clubChecked}, different: ${clubMismatches.length}${clubMismatches.length ? "\n" + clubMismatches.join("\n") : ""}`);
// The current week is the club ranking itself, as in rate.mjs's club history, so the race ends on the site's list.
// That ranking counts each player for their registered club, so a recent club change shows as a step in the last week.
const { clubs: clubRanking } = read("ratings.json");
for (const [pool, list] of Object.entries(clubRanking)) {
  races[`clubs-${pool}`][weekCount - 1] = list.slice(0, KEEP).map((c) => [c.club, pool === "combined" ? hundredths(c.score) : Math.round(c.strength)]);
  if (pool === "combined") {
    clubPoolRanks[weekCount - 1] = new Map(list.map((c) => [c.club, POOL_ORDER.map((p) => c.pools[p].rank)]));
    continue;
  }
  // ... and its players counted
  clubContributors[pool][weekCount - 1] = new Map(list.map((c) => [c.club, c.top.map((slot) => slot.map((m) => (playerNames.set(m.id, m.name), m.id)))]));
}

// Each race as the videos read it (prepare.mjs adds the logos): the weeks, everyone ever in its top 10 with their
// value each week (null outside the top KEEP) and their club as periods [firstWeek, club], and each week's top 10
const RACES = {
  "combined-men": ["combined", 2],
  "combined-women": ["combined", 2],
  ...Object.fromEntries(Object.keys(PLAYER_LISTS).map((list) => [`u19-${list}`, ["u19", 0]])),
  "u19-combined-men": ["u19", 2],
  "u19-combined-women": ["u19", 2],
  ...Object.fromEntries(["men", "women", "mensDoubles", "womensDoubles", "mixedDoubles", "combined"].map((pool) => [`clubs-${pool}`, ["clubs", pool === "combined" ? 2 : 0]])),
};
// A player's club as periods of global weeks, from the pool they have played most (of those in `pools`)
function clubPeriods(id, pools) {
  const p = Object.entries(playerPools.get(id) ?? {})
    .filter(([pool]) => pools.includes(pool))
    .map(([, p]) => p)
    .sort((a, b) => b.matches - a.matches)[0];
  if (!p) return [[0, ""]];
  const offset = weekIndex(p.firstWeek);
  const periods = p.clubs.map(([i, club]) => [offset + i, club]);
  if (periods.length) periods[0][0] = 0;
  return periods.length ? periods : [[0, ""]];
}
const nameOf = (id) => Object.values(playerPools.get(id) ?? {})[0]?.name ?? "";

mkdirSync(OUT, { recursive: true });
for (const [race, [group, decimals]] of Object.entries(RACES)) {
  const byWeek = races[race];
  const keys = [...new Set(byWeek.flatMap((list) => list.slice(0, 10).map(([key]) => key)))];
  const ids = new Map(keys.map((key, i) => [key, group === "clubs" ? i + 1 : key]));
  const values = new Map(keys.map((key) => [key, Array(weekCount).fill(null)]));
  byWeek.forEach((list, w) => list.forEach(([key, value]) => values.get(key)?.splice(w, 1, value)));
  // The pools to take a player's club from: the list's own, or all three of a combined list
  const list = race.replace(/^u19-/, "");
  const pools = PLAYER_LISTS[list] ? [PLAYER_LISTS[list][0]] : Object.keys(senior);
  const players = keys.map((key) => ({
    id: ids.get(key),
    name: group === "clubs" ? key : nameOf(key),
    values: values.get(key),
    clubs: group === "clubs" ? [[0, key]] : clubPeriods(key, pools),
    // The juniors' birth year, for the line races' seasons left as a junior
    ...(group === "u19" ? { born: birthYears[key] ?? null } : {}),
  }));
  const top = byWeek.map((list) => list.slice(0, 10).map(([key]) => ids.get(key)));
  // A club race of one pool: each club's players or pairs counted, as periods [firstWeek, [[id], [id, id], ...]] that
  // start whenever they change, and the names of everyone in them
  const extra = {};
  const pool = race.replace(/^clubs-/, "");
  if (group === "clubs" && clubContributors[pool]) {
    const used = new Set();
    extra.contributors = Object.fromEntries(
      keys.map((club) => {
        const periods = [];
        clubContributors[pool].forEach((counted, w) => {
          const slots = counted.get(club) ?? [];
          if (JSON.stringify(periods.at(-1)?.[1]) !== JSON.stringify(slots)) periods.push([w, slots]);
          slots.flat().forEach((id) => used.add(id));
        });
        return [ids.get(club), periods];
      }),
    );
    extra.names = Object.fromEntries([...used].map((id) => [id, playerNames.get(id)]));
  }
  // The combined club race: each club's rank in the five pools, as periods [firstWeek, ranks] (POOL_ORDER)
  if (race === "clubs-combined") {
    extra.poolRanks = Object.fromEntries(
      keys.map((club) => {
        const periods = [];
        clubPoolRanks.forEach((ranks, w) => {
          const r = ranks?.get(club) ?? null;
          if (JSON.stringify(periods.at(-1)?.[1]) !== JSON.stringify(r)) periods.push([w, r]);
        });
        return [ids.get(club), periods];
      }),
    );
  }
  // The juniors' doubles races: each player's most common partner, as periods [firstWeek, [[name, matches], ...]]
  if (playerPartners[race]) {
    extra.partners = Object.fromEntries(
      keys.map((id) => {
        const periods = [];
        playerPartners[race].forEach((byId, w) => {
          const partners = byId?.get(id);
          if (partners && JSON.stringify(periods.at(-1)?.[1]) !== JSON.stringify(partners)) periods.push([w, partners]);
        });
        return [id, periods];
      }),
    );
  }
  // The juniors' combined races: each player's places in their three disciplines, as periods [firstWeek, ranks]
  if (playerPoolRanks[race]) {
    extra.poolRanks = Object.fromEntries(
      keys.map((id) => {
        const periods = [];
        playerPoolRanks[race].forEach((ranks, w) => {
          const r = ranks?.get(id) ?? null;
          if (JSON.stringify(periods.at(-1)?.[1]) !== JSON.stringify(r)) periods.push([w, r]);
        });
        return [id, periods];
      }),
    );
    extra.poolLabels = COMBINED_LABELS[race.endsWith("-women") ? "K" : "M"];
  }
  writeFileSync(`${OUT}/${race}.json`, JSON.stringify({ list: race, group, decimals, weeks, players, top, ...extra }));
  // When the race fills up: the first week with ten in its top 10
  const full = top.findIndex((ids) => ids.length >= 10);
  console.log(`${race}: ${players.length} in its top 10, full from ${weeks[full] ?? "never"}`);
}
