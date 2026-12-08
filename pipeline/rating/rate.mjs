// Calculate Elo ratings from the fetched tournament and league data (see README.md).
// Usage: node rating/rate.mjs
// Also importable: collectGames() and computeRatings(games, inactivity) for tuning.
//
// Reads data/portalen/*.json, data/league/*.json, the matches played so far in tournaments not
// yet on badmintonportalen from their Cup2000 draws (cup2000-results.mjs), and the tournaments of
// 2007 to 2014 from Profixio (data/profixio/*.json, fetch-profixio.mjs), whose players are identified
// on every run (profixio-players.mjs). Players not identified there are rated, but have no page.
// Writes data/ratings.json (current ratings and strongest clubs per pool), data/ratings-weekly.json and
// data/history/<id>.json (each player's rating at the end of every week, for history graphs), and
// data/matches/<id>.json (each player's matches and biggest wins and losses per pool, and their rivals
// over all pools, in singles and in doubles), data/junior.json (the U19 rankings, from junior matches only) and data/combined.json
// (the combined rankings of singles, doubles and mixed doubles, men and women, also for juniors).
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import * as R from "./rules.mjs";
import { createHash } from "node:crypto";
import { provisionalTournaments, normalize } from "../draws/cup2000-results.mjs";
import { identifyAll } from "../profixio/profixio-players.mjs";
import { fillFromMerged, samePlayer, withSamePlayers } from "./same-players.mjs";
import { withTidyNames } from "./names.mjs";
import { PIPELINE as DIR } from "../paths.mjs";

// Rating pool per discipline. Every pool is rated separately.
const POOLS = { MensSingles: "men", WomensSingles: "women", MensDoubles: "mensDoubles", WomensDoubles: "womensDoubles", MixedDoubles: "mixedDoubles" };
const DOUBLES = new Set(["mensDoubles", "womensDoubles", "mixedDoubles"]);
// Calibration stats skip the warm-up seasons and players with too few matches.
const CALIBRATION_FROM = R.SETTLED_FROM;
const CALIBRATION_MIN_MATCHES = 10;
// Per player and pool: this many last matches, and biggest wins and losses (by win chance before the match).
const BIGGEST_MATCHES = 5;
// Upsets kept per week (data/upsets.json): the matches won with the lowest win chance. Only
// matches between settled players count: every player has 10+ matches (as for biggest wins) and a
// rating certain to within ±250 in singles, ±180 on the half-size doubles scale (RD before the match, about the more
// certain half of ranked players), so a fast-improving junior beating a favourite isn't an upset.
const WEEKLY_UPSETS = 10;
const UPSET_MAX_RD = { singles: 125, doubles: 90 * R.DOUBLES_UNIT };
// Rivals: opponents met at least RIVAL_MIN_MATCHES times in all disciplines together (and likewise in singles alone and
// in doubles alone: men's, women's and mixed together), closest first by the average point
// margin d (as in the margin of victory weight). The average is pulled towards a typical margin
// as if there were RIVAL_PRIOR_MATCHES more matches, so many close matches beat a few: with 10, a
// long rivalry (20-30 meetings at a 10-13% margin) beats three very close matches.
const RIVAL_MIN_MATCHES = 3;
const RIVAL_PRIOR_MATCHES = 10;
const TYPICAL_MARGIN = 0.2;
const RIVALS = 3;
// The junior rankings: players under this age in the season (U19), by birth year
const JUNIOR_AGE = 19;
// Club history: a tournament club counts for this long; otherwise the league team's club is used.
const TOURNAMENT_CLUB_DAYS = 365;
// Club strength per pool: a weighted average of the club's best ranked players (singles) or pairs
// (doubles), the best counting most. `slots`: players or pairs counted; `pairs`: "doubles" pairs the
// 1st and 2nd best players, the 3rd and 4th, ...; "mixed" pairs the k-th best man with the k-th
// best woman. A pair counts at the average of its two players. Weights fall linearly (4-3-2-1).
const CLUB_STRENGTH = {
  men: { slots: 4 },
  women: { slots: 4 },
  mensDoubles: { slots: 3, pairs: "doubles" },
  womensDoubles: { slots: 3, pairs: "doubles" },
  mixedDoubles: { slots: 4, pairs: "mixed" },
};
const slotWeights = (slots) => Array.from({ length: slots }, (_, i) => (slots - i) / ((slots * (slots + 1)) / 2));
const clubStrengthLabel = ({ slots, pairs }) =>
  `${pairs ? `best ${slots} pairs` : `best ${slots} players`}, weighted ${slotWeights(slots).map((w) => Math.round(w * 100) + "%").join("/")}`;

// A club's strength in a pool from its ranked members (best first; { rating, gender }). Places the
// club can't fill count at `replacement`: the lowest rating among ranked players in the pool
// (in mixed doubles { M, K }), so a club with fewer players ranks lower but is still listed, and an
// extra real player never makes a club weaker. Returns the strength and the slots filled (each a
// list of members), or null without any members.
export function clubStrength(pool, members, replacement) {
  if (!members.length) return null;
  const { slots, pairs } = CLUB_STRENGTH[pool];
  const weights = slotWeights(slots);
  const filled = [];
  let strength = 0;
  for (let i = 0; i < slots; i++) {
    let slot;
    if (!pairs) slot = [members[i]];
    else if (pairs === "doubles") slot = [members[2 * i], members[2 * i + 1]];
    else slot = [members.filter((m) => m.gender === "M")[i], members.filter((m) => m.gender === "K")[i]];
    const fallback = (j) => (pairs === "mixed" ? replacement[j === 0 ? "M" : "K"] : replacement);
    const value = slot.reduce((sum, m, j) => sum + (m ? m.rating : fallback(j)), 0) / slot.length;
    strength += weights[i] * value;
    if (slot.some(Boolean)) filled.push(slot.filter(Boolean));
  }
  return { strength, filled };
}
// The lowest rating among ranked players ({ rating, gender }), per gender in mixed doubles
export function replacementRating(pool, ranked) {
  const lowest = (list) => Math.min(...list.map((p) => p.rating), Infinity);
  if (pool !== "mixedDoubles") return lowest(ranked);
  return { M: lowest(ranked.filter((p) => p.gender === "M")), K: lowest(ranked.filter((p) => p.gender === "K")) };
}

// The standard score among `values`: how far a value is above or below their mean, in their standard deviations
function standardScore(values) {
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  const sd = Math.sqrt(values.reduce((a, b) => a + (b - mean) ** 2, 0) / values.length);
  return (x) => (x - mean) / sd;
}

// Combined rankings: men's and women's singles, doubles and mixed doubles together
const COMBINED_POOLS = { M: ["men", "mensDoubles", "mixedDoubles"], K: ["women", "womensDoubles", "mixedDoubles"] };
// Per gender, the players ranked in at least two of their three disciplines, best first, by the
// average of their standard score in each (their rating minus the mean of those players ranked in
// it, divided by their standard deviation), as for the clubs' combined list: the pools are separate
// scales with different spreads, so each discipline counts equally this way. A discipline a player
// isn't ranked in counts with their rating there if they have one that `inactiveRating(pool, id)`
// returns (their level when they last played it, less any not playing penalty). Otherwise it counts as
// their weaker one, so specialists (doubles players who don't play singles) are ranked too, but
// leaving a discipline out never raises a score; and at most as anyone ranked in
// it who is at least as good in both the player's other disciplines, so a specialist never ranks
// above someone as good everywhere they play who plays the third one too (the same rank is worth a
// different standard score in each discipline: men's mixed doubles has far fewer players, so its
// scores are lower at the same rank, and a weaker one from singles or doubles came out higher than
// the actual mixed doubles score of a better player). `ranked`: pool -> ranked players
// ({ id, rating, gender }; mixed doubles both genders), each with any other fields to keep. Each
// player's `entries` are per discipline: the inactive rating used, or undefined where none counted.
// Per gender: the `list` and the `scales` used (each discipline's standard score function); with
// `scales` given (another week's), those instead of this field's own (for the score change since
// last week that comes from the player's own ratings only).
export function combinedRanking(ranked, inactiveRating = () => null, scales = null) {
  return Object.fromEntries(
    Object.entries(COMBINED_POOLS).map(([gender, pools]) => {
      const byPool = pools.map((pool) => new Map(ranked[pool].filter((p) => pool !== "mixedDoubles" || p.gender === gender).map((p) => [p.id, p])));
      const ids = [...new Set(byPool.flatMap((map) => [...map.keys()]))].filter((id) => byPool.filter((map) => map.has(id)).length >= 2);
      const zScore = scales?.[gender] ?? byPool.map((map) => standardScore(ids.filter((id) => map.has(id)).map((id) => map.get(id).rating)));
      const list = ids
        .map((id) => {
          const scores = byPool.flatMap((map, i) => (map.has(id) ? [zScore[i](map.get(id).rating)] : []));
          const entries = byPool.map((map) => map.get(id));
          const missing = byPool.findIndex((map) => !map.has(id));
          const inactive = missing >= 0 ? inactiveRating(pools[missing], id) : null;
          if (inactive) {
            scores.push(zScore[missing](inactive.rating));
            entries[missing] = inactive;
          } else if (missing >= 0) {
            const played = byPool.filter((map) => map.has(id));
            let fill = Math.min(...scores);
            for (const [other, p] of byPool[missing]) {
              if (played.every((map) => map.get(other)?.rating >= map.get(id).rating)) fill = Math.min(fill, zScore[missing](p.rating));
            }
            scores.push(fill);
          }
          return { id, entries, score: scores.reduce((a, b) => a + b, 0) / pools.length };
        })
        .sort((a, b) => b.score - a.score)
        .map((p, i) => ({ rank: i + 1, ...p }));
      return [gender, { list, scales: zScore }];
    }),
  );
}

const readDir = (sub) =>
  readdirSync(`${DIR}data/${sub}`).map((f) => JSON.parse(readFileSync(`${DIR}data/${sub}/${f}`, "utf8")));

// Club short name -> regional association. Official list from fetch-clubs.mjs; clubs no
// longer in it (merged or defunct) fall back to the region of the regional leagues they played in.
const clubName = (club) => (club ?? "").replace(/\s+\d+$/, "").trim(); // "Sotra 2" -> "Sotra"
export function regionLookup() {
  const regions = new Map();
  for (const c of JSON.parse(readFileSync(`${DIR}data/clubs.json`, "utf8"))) regions.set(c.name, c.region);
  const votes = new Map();
  for (const g of readDir("league")) {
    if (g.regionId === 200001) continue; // national leagues
    for (const t of g.ties) {
      for (const team of [t.home, t.away]) {
        const v = votes.get(clubName(team)) ?? {};
        v[g.region] = (v[g.region] ?? 0) + 1;
        votes.set(clubName(team), v);
      }
    }
  }
  for (const [club, v] of votes) {
    if (!regions.has(club)) regions.set(club, Object.entries(v).sort((a, b) => b[1] - a[1])[0][0]);
  }
  return (club) => regions.get(clubName(club)) ?? null;
}

// Tournament matches are stored group stage first, knockout rounds up to the final.
// Across classes of the same tournament, play group stages first, then rounds by size.
function roundStage(round) {
  if (/^pulje/i.test(round)) return 0;
  const fraction = round.match(/1\s*\/\s*(\d+)/);
  if (fraction) return 10 - Math.log2(+fraction[1]); // 1/64 -> 4, 1/8 -> 7
  if (/kvart/i.test(round)) return 8;
  if (/semi/i.test(round)) return 9;
  if (/finale/i.test(round)) return 10;
  return 0;
}

export const skipped = { walkover: 0, bye: 0, unplayed: 0, noPlayer: 0, removed: 0 };

// A match's key: its tournament (T<id>) or league tie (L<id>) and the player ids of both sides,
// e.g. "T7143 47570 vs 24320" or "L13068 17534+43350 vs 23978+42948". When the same sides meet
// again in a tournament (a group match and a final), later meetings get ".2", ".3", ... in playing
// order: "T588.2 26596 vs 24788". Shown on player pages and used in corrections.txt.
const sideIds = (side) => side.map((p) => p.id).join("+");
export const matchKey = (source, side1, side2) => `${source} ${sideIds(side1)} vs ${sideIds(side2)}`;
// Order-independent form, to find a match whichever order its sides are written in
const canonical = (source, ids1, ids2) => `${source} ${[ids1, ids2].map((ids) => ids.split("+").sort().join("+")).sort().join(" vs ")}`;

// Manual corrections of results that are wrong on badmintonportalen (corrections.txt):
//   <key>  walkover | remove | score <sets> | winner <1|2>   # note
// `score` and `winner` follow the side order written in the line.
function readCorrections() {
  const corrections = new Map();
  const text = (() => {
    try {
      return readFileSync(`${DIR}inputs/corrections.txt`, "utf8");
    } catch {
      return "";
    }
  })();
  text.split("\n").forEach((raw, i) => {
    const line = raw.split("#")[0].trim();
    if (!line) return;
    // Keys: T<tournament id> (TP<id> for Profixio's), L<tie id>; player ids negative for Profixio's
    // players without a page, and a merged player's other ids (same-players.txt) read as the id kept
    const m = line.match(/^([TL]P?\d+(?:\.\d+)?)\s+([-\d+]+)\s+vs\s+([-\d+]+)\s+(walkover|remove|score\s+\S+|winner\s+[12])$/i);
    if (!m) return console.warn(`corrections.txt line ${i + 1}: can't read "${raw.trim()}"`);
    const [source, ids1, ids2] = [m[1], ...[m[2], m[3]].map((ids) => ids.split("+").map((id) => samePlayer(+id)).join("+"))];
    const action = m[4];
    corrections.set(canonical(source, ids1, ids2), { line: i + 1, text: raw.trim(), ids1, action: action.toLowerCase().split(/\s+/), used: false });
  });
  return corrections;
}
let corrections = new Map();

// Applies a correction to a match: returns the corrected match, or null to drop it.
function correct(m, source) {
  const c = corrections.get(canonical(source, sideIds(m.side1), sideIds(m.side2)));
  if (!c) return m;
  c.used = true;
  const [action, value] = c.action;
  // Does the line list the match's side 1 first?
  const sameOrder = c.ids1.split("+").sort().join("+") === m.side1.map((p) => p.id).sort().join("+");
  if (action === "remove") return null;
  if (action === "walkover") return { ...m, walkover: true };
  if (action === "winner") return { ...m, winner: sameOrder === (value === "1") ? 1 : 2 };
  // score: sets as written in the line, turned to the match's side order; the winner follows
  const sets = R.parseSets(value).map(([a, b]) => (sameOrder ? [a, b] : [b, a]));
  const won1 = sets.filter(([a, b]) => a > b).length;
  const won2 = sets.filter(([a, b]) => b > a).length;
  return { ...m, score: sets.map((x) => x.join("/")).join(","), walkover: false, winner: won1 > won2 ? 1 : won2 > won1 ? 2 : null };
}

// Matches from one source ("T588", "L13279") with corrections.txt applied, keyed as toGame keys them:
// each corrected, or null where removed
let correctionsRead = false;
function correctedList(source, matches) {
  if (!correctionsRead) {
    corrections = readCorrections();
    correctionsRead = true;
  }
  const seen = new Map();
  return matches.map((match) => {
    // Merged ids as the id kept, names as they're written (names.mjs: "lasse hansen" → "Lasse Hansen")
    const m = withTidyNames(withSamePlayers(match));
    let key = source;
    if (m.side1.length && m.side2.length) {
      const pair = canonical(source, sideIds(m.side1), sideIds(m.side2));
      const n = (seen.get(pair) ?? 0) + 1;
      seen.set(pair, n);
      if (n > 1) key = `${source}.${n}`;
    }
    return correct(m, key);
  });
}

// A badmintonportalen tournament's matches with corrections.txt applied (removed matches left out):
// for other scripts (achievements.mjs, the event winners)
export function correctedMatches(t) {
  return correctedList(`T${t.tournamentId}`, t.matches ?? []).filter(Boolean);
}

// A league tie's matches with corrections.txt applied, in their places: a removed match (it didn't
// happen) as not played, without a score or winner. For team-matches.mjs, so the team match pages
// show what was rated.
export function correctedTieGames(tie) {
  return correctedList(`L${tie.matchId}`, tie.games).map((m, i) => m ?? { ...tie.games[i], score: null, winner: null, walkover: false });
}

// Scores to review: impossible for the season's set formats, or extreme blowouts (at most 1 point
// per set for the loser), which are sometimes no-shows entered as a score.
const suspicious = [];
const checked = new Map(); // matches checked per tournament or tie
const meetings = new Map(); // times the same sides have met in a tournament or tie so far
function checkScore(m, meta) {
  if (m.walkover || !m.score || !m.side1.length || !m.side2.length) return;
  const sets = R.parseSets(m.score);
  if (!sets.length || R.isWalkover(m, sets, meta.day)) return;
  checked.set(meta.source, (checked.get(meta.source) ?? 0) + 1);
  const reason = !R.scoreFitsSeason(sets, meta.day)
    ? "impossible for the season's set format"
    : sets.every(([a, b]) => Math.min(a, b) <= 1)
      ? "extreme blowout"
      : null;
  if (reason) {
    suspicious.push({
      day: meta.day, key: matchKey(meta.keySource ?? meta.source, m.side1, m.side2), sets, reason, event: meta.event, discipline: m.discipline,
      sides: [m.side1, m.side2].map((side) => side.map((p) => p.name).join(" + ")),
    });
  }
}

// The review list as text: grouped by season (newest first) and reason, every entry a commented
// description followed by a line that can be copied into corrections.txt as it is.
const DISCIPLINE_NAMES = { MensSingles: "Men's singles", WomensSingles: "Women's singles", MensDoubles: "Men's doubles", WomensDoubles: "Women's doubles", MixedDoubles: "Mixed doubles" };
const REASONS = [
  ["impossible for the season's set format", (season) => `Impossible for the set format (sets to ${season >= 2026 ? "15, cap 21" : "21, cap 30"}, or 11 in some junior classes)`],
  ["extreme blowout", () => "Extreme blowouts (the loser scored at most 1 point per set)"],
];
function suspiciousReport(review) {
  const seasonOf = (day) => (+day.slice(5, 7) >= 7 ? +day.slice(0, 4) : +day.slice(0, 4) - 1);
  const keyWidth = Math.max(...review.map((r) => r.key.length));
  const lines = [
    "# Scores that may be wrong on badmintonportalen, written by rate.mjs. Don't edit this file: it is",
    "# rewritten on every run.",
    "#",
    "# To fix a match, copy its line (the one without #) into corrections.txt and replace",
    "# \"score ...\" with the correction: walkover, remove, score <sets> or winner <1|2>.",
    "# Scores are written from the first side's point of view. For impossible scores the line already",
    "# suggests the most likely intended score (one typo per wrong set; see suggestScore in rules.mjs).",
    "#",
    `# ${review.length} scores to check.`,
  ];
  for (const [season, inSeason] of [...Map.groupBy(review, (r) => seasonOf(r.day))].sort((a, b) => b[0] - a[0])) {
    const title = `${season}/${season + 1}: ${inSeason.length} ${inSeason.length === 1 ? "score" : "scores"}`;
    lines.push("", "", `# ${"=".repeat(96)}`, `# ${title}`, `# ${"=".repeat(96)}`);
    for (const [reason, heading] of REASONS) {
      const entries = inSeason.filter((r) => r.reason === reason);
      if (!entries.length) continue;
      lines.push("", `# --- ${heading(season)}: ${entries.length} ---`);
      for (const r of entries) {
        const score = r.sets.map((set) => set.join("-")).join(", ");
        const recorded = r.sets.map((set) => set.join("/")).join(",");
        const suggestion = reason.startsWith("impossible") ? R.suggestScore(r.sets, r.day) : null;
        const line = suggestion
          ? `score ${suggestion.map((set) => set.join("/")).join(",")}  # was ${recorded}`
          : `score ${recorded}${reason.startsWith("impossible") ? "  # no clear fix: check by hand" : ""}`;
        lines.push(
          "",
          `# ${r.day}  ${r.event} · ${DISCIPLINE_NAMES[r.discipline] ?? r.discipline}`,
          `#   ${r.sides[0]}  ${score}  ${r.sides[1]}`,
          `${r.key.padEnd(keyWidth)}  ${line}`
        );
      }
    }
  }
  return lines.join("\n") + "\n";
}

// Both sides complete (one player in singles, two in doubles), all with ids
const complete = (pool, sides) => sides.every((side) => side.length === (DOUBLES.has(pool) ? 2 : 1) && side.every((p) => p.id));

// One rateable game: both sides complete, all with ids. With meta.previews, a league match not played
// (a walkover, no result, or removed in corrections.txt: shown not played) whose sides are complete is
// returned as a preview instead (`preview: true`): not rated, only its chance from the ratings before it
// (computeRatings' `previews`).
function toGame(match, meta) {
  // A person with more than one id is rated under the one kept (same-players.txt); names as they're written (names.mjs)
  const original = withTidyNames(withSamePlayers(match));
  const pool = POOLS[original.discipline];
  if (!pool) return null;
  // Number repeated meetings of the same sides in the same tournament or tie
  if (original.side1.length && original.side2.length) {
    const pair = canonical(meta.source, sideIds(original.side1), sideIds(original.side2));
    const n = (meetings.get(pair) ?? 0) + 1;
    meetings.set(pair, n);
    if (n > 1) meta = { ...meta, keySource: `${meta.source}.${n}` };
  }
  const m = correct(original, meta.keySource ?? meta.source);
  const { side1, side2 } = m ?? original;
  const preview = () => (meta.previews && complete(pool, [side1, side2]) ? { preview: true, pool, side1, side2, key: matchKey(meta.keySource ?? meta.source, side1, side2), ...meta } : null);
  if (!m) {
    skipped.removed++;
    return preview();
  }
  if (m === original) checkScore(m, meta);
  const sets = R.parseSets(m.score ?? "");
  if (R.isWalkover(m, sets, meta.day)) {
    skipped.walkover++;
    return preview();
  }
  if (!m.side1.length || !m.side2.length) {
    skipped.bye++;
    return null;
  }
  const sides = [m.side1, m.side2];
  if (!complete(pool, sides)) {
    skipped.noPlayer++;
    return null;
  }
  const s = R.result(m, sets);
  if (s === null) {
    skipped.unplayed++;
    return preview();
  }
  // Cross-region: every player's region is known and the two sides share none.
  const [r1, r2] = sides.map((side) => side.map((p) => regionOf(p.club)));
  const crossRegion = [...r1, ...r2].every(Boolean) && !r1.some((r) => r2.includes(r));
  return { pool, side1: m.side1, side2: m.side2, s, sets, crossRegion, key: matchKey(meta.keySource ?? meta.source, m.side1, m.side2), ...meta };
}

let regionOf;
// A club's regional association (after collectGames), or null for foreign clubs and combined teams
export const clubRegion = (club) => regionOf?.(club) ?? null;

// The tournaments of 2007 to 2014 from Profixio (fetch-profixio.mjs), with their players identified
// (profixio-players.mjs). A player not identified is one player per name, with a negative id (from
// the name's hash): rated, as their results count for everyone they met, but without a page
// (`anonymous`). For testing, PROFIXIO=off leaves the tournaments out and PROFIXIO=identified keeps
// only the matches whose players are all identified (BENCHMARK.md, "Profixio tournaments").
export function profixioTournaments(mode = "all") {
  const dir = `${DIR}data/profixio`;
  if (mode === "off" || !existsSync(dir)) return [];
  const tournaments = readdirSync(dir)
    .filter((f) => f.endsWith(".json"))
    .sort()
    .map((f) => JSON.parse(readFileSync(`${dir}/${f}`, "utf8")));
  identifyAll(tournaments);
  const id = (p) => p.id ?? -parseInt(createHash("sha256").update(normalize(p.name)).digest("hex").slice(0, 12), 16);
  for (const t of tournaments) {
    if (mode === "identified") t.matches = t.matches.filter((m) => [...m.side1, ...m.side2].every((p) => p.id));
    for (const m of t.matches) for (const p of [...m.side1, ...m.side2]) p.id = id(p);
    // A pair of the same initials twice that are still one player (not told apart) is left out
    t.matches = t.matches.filter((m) => [m.side1, m.side2].every((side) => new Set(side.map((p) => p.id)).size === side.length));
  }
  return tournaments;
}
// A player without a page: not identified in a Profixio tournament
export const anonymous = (id) => id < 0;

// Profixio's clubs are often wrong (a pair's one club for both players, a club a player never played
// for), which made players jump to a club for one tournament. An identified player's Profixio club
// that they have in that one tournament only, and in no league team, is left out (null) when they
// have another club that is confirmed (in two or more tournaments, or a league team's): it doesn't
// change their club history, nor make a match cross-region.
function confirmProfixioClubs(tournaments, groups) {
  const seen = new Map(); // id -> club -> tournament ids, "L" for a league team
  const add = (p, club, where) => {
    if (!(p.id > 0) || !club || club.includes("/")) return;
    const id = samePlayer(p.id);
    if (!seen.has(id)) seen.set(id, new Map());
    const clubs = seen.get(id);
    if (!clubs.has(club)) clubs.set(club, new Set());
    clubs.get(club).add(where);
  };
  for (const t of tournaments) for (const m of t.matches) for (const p of [...m.side1, ...m.side2]) add(p, p.club, t.tournamentId);
  for (const g of groups) for (const tie of g.ties) for (const m of tie.games) for (const p of [...(m.side1 ?? []), ...(m.side2 ?? [])]) add(p, clubName(p.club), "L");
  const confirmed = (where) => where.size >= 2 || where.has("L");
  for (const t of tournaments) {
    if (!String(t.tournamentId).startsWith("P")) continue;
    for (const m of t.matches) {
      for (const p of [...m.side1, ...m.side2]) {
        const clubs = p.id > 0 && p.club ? seen.get(samePlayer(p.id)) : null;
        const where = clubs?.get(p.club);
        if (where && !confirmed(where) && [...clubs.values()].some(confirmed)) p.club = null;
      }
    }
  }
}

export function collectGames({ profixio = process.env.PROFIXIO } = {}) {
  regionOf = regionLookup();
  corrections = readCorrections();
  suspicious.length = 0;
  checked.clear();
  meetings.clear();
  const games = [];
  const tournaments = [...readDir("portalen"), ...provisionalTournaments(), ...profixioTournaments(profixio)];
  const groups = readDir("league");
  confirmProfixioClubs(tournaments, groups);
  for (const t of tournaments) {
    t.matches.forEach((m, i) => {
      const g = toGame(m, {
        day: t.startDate,
        source: `T${t.tournamentId}`,
        order: roundStage(m.round) * 100000 + i,
        // Profixio's (tournament ids "P…") read with its own junior classes (rules.mjs profixioLevel)
        level: (String(t.tournamentId).startsWith("P") ? R.profixioLevel : R.tournamentLevel)(m.className),
        event: `${t.name} (${m.className})`,
      });
      if (g) games.push(g);
    });
  }
  leaguePreviews.length = 0;
  for (const group of groups) {
    for (const tie of group.ties) {
      const meta = (game, order) => ({
        day: tie.time.slice(0, 10),
        source: `L${tie.matchId}`,
        order,
        home: 1, // side 1 is the home team in every league tie
        level: R.leagueLevel(group.ageGroup, group.division, game),
        event: `${group.division} ${group.group} (${game})`,
      });
      tie.games.forEach((m, i) => {
        const g = toGame(m, { ...meta(m.game, i), previews: true });
        if (g?.preview) leaguePreviews.push(g);
        else if (g) games.push(g);
      });
      // The golden set (play-off ties at 4-4): one set, not rated; previewed after the tie's matches
      const golden = tie.goldenSet;
      const pool = golden && POOLS[golden.discipline];
      if (pool && complete(pool, [golden.side1, golden.side2])) {
        leaguePreviews.push({ preview: true, golden: true, pool, side1: golden.side1, side2: golden.side2, ...meta(golden.game, tie.games.length) });
      }
    }
  }
  leaguePreviews.sort(byPlayingOrder);
  for (const c of corrections.values()) {
    if (!c.used) console.warn(`corrections.txt line ${c.line}: no such match: "${c.text}"`);
  }
  return games.sort(byPlayingOrder);
}
const byPlayingOrder = (x, y) => x.day.localeCompare(y.day) || x.source.localeCompare(y.source) || x.order - y.order;
// League matches not played whose sides are known, and golden sets (after collectGames, in playing
// order): for computeRatings' `previews`
export const leaguePreviews = [];

// Day arithmetic on ISO dates
const DAY_MS = 86_400_000;
const toTime = (day) => Date.parse(`${day}T00:00:00Z`);
const addDays = (day, n) => new Date(toTime(day) + n * DAY_MS).toISOString().slice(0, 10);
// Monday of the week containing `day`
const weekStart = (day) => addDays(day, -((new Date(toTime(day)).getUTCDay() + 6) % 7));

// A "return" is a player's first matches after a long break. Used to check whether the
// not playing penalty matches how returning players actually perform.
const RETURN_GAP_DAYS = 365;
const RETURN_MATCHES = 5;

// onGame(game, side1, side2, expected1) is called before each rating update, for analysis; sides are
// arrays of player states. Experiment hooks (defaults follow the README): startRating(level, pool),
// seedRating(pool, side, level, players), kMultiplier(game), playerMultiplier(player, game, opponents), ratingMultiplier(r, pool), expectedScore(ra, rb, pool),
// kappa, doublesKappa (base K-factor for doubles), doublesSplit ("rd" or "equal": how a doubles
// side's rating change is shared between the partners), levelWeight(level), juniorK(level) (or a number for every junior match),
// marginWeight(sets, s, game), crossRegionK, minRating(pool) (no rating, start or after a match, goes
// below it), foreignBonus (null: foreign players start at their class's start), profixioBonus (the
// same for players new in a Profixio tournament, 2007-2014), doublesPull
// (null: off), homeAdvantage(game) (rating points added to side 1, the home team in league ties),
// afterMatch(player, game, players) (after each match's update) and ratingPeriod(game) (a key: games
// with the same key are rated from the ratings before the first and updated together). inactivity.floor
// may be a function of the pool. previews (leaguePreviews): league matches not rated, given their
// chance from the ratings at that point in data/league-games.json without changing any rating.
export function computeRatings(
  games,
  inactivity = R.INACTIVITY,
  {
    weekly: keepWeekly = true,
    onGame,
    startRating = R.startRating,
    seedRating,
    kMultiplier,
    playerMultiplier,
    ratingMultiplier = R.ratingMultiplier,
    expectedScore = R.expectedScore,
    kappa = R.KAPPA,
    doublesKappa = R.DOUBLES_KAPPA,
    doublesSplit = R.DOUBLES_SPLIT,
    levelWeight = (level) => R.TIERS[level.tier].weight,
    juniorK = R.juniorWeight,
    marginWeight = R.marginWeight,
    crossRegionK = R.CROSS_REGION_K,
    minRating = R.minRatingOf,
    foreignBonus = R.FOREIGN_START_BONUS,
    profixioBonus = R.PROFIXIO_START_BONUS,
    doublesPull = R.DOUBLES_PULL,
    homeAdvantage,
    afterMatch,
    ratingPeriod,
    previews = [],
  } = {}
) {
  const players = Object.fromEntries(Object.values(POOLS).map((pool) => [pool, new Map()]));
  // For the club history (getPlayer): a league match for the registered club is a move, unless their
  // next tournament is for another club (a loan to the club they later joined). Each player's tournament
  // entries [day, club], in playing order.
  const registered = registeredClubs();
  const entries = new Map();
  for (const g of games) {
    if (!g.source.startsWith("T")) continue;
    for (const side of [...g.side1, ...g.side2]) {
      if (!side.club) continue;
      if (!entries.has(side.id)) entries.set(side.id, []);
      entries.get(side.id).push([g.day, side.club]);
    }
  }
  const movedTo = (id, club, day) => {
    if (!club || club !== registered.get(id)) return false;
    const list = entries.get(id) ?? [];
    let lo = 0;
    for (let hi = list.length; lo < hi; ) {
      const mid = (lo + hi) >> 1;
      if (list[mid][0] <= day) lo = mid + 1;
      else hi = mid;
    }
    return lo === list.length || list[lo][1] === club;
  };
  // Prediction accuracy per pool
  const calibration = Object.fromEntries(Object.keys(players).map((pool) => [pool, { n: 0, correct: 0, logLoss: 0 }]));
  // surprise: mean (actual - expected) score. items: [rating before the return, days away, actual - expected]
  const returns = { n: 0, surprise: 0, logLoss: 0, items: [] };
  // Upsets by week (Monday): decisive matches between settled players won by the side with less
  // than an even chance
  const upsets = new Map();
  // League games by team match (data/league-games.json, for team-matches.mjs): matchId -> game index ->
  // the home side's win chance, each player's rating before and change, and whether it was an upset
  // (by the rules for the weekly upsets)
  const leagueGames = new Map();

  // The rating with the not playing penalty for the time between the end of the grace period and
  // `day` (null: no penalty to apply up to then)
  function penalized(p, day) {
    if (!inactivity.halfLifeDays || !p.lastPlayed) return null;
    let from = addDays(p.lastPlayed, inactivity.graceDays);
    if (p.penalizedUntil > from) from = p.penalizedUntil;
    if (day <= from) return null;
    const floor = typeof inactivity.floor === "function" ? inactivity.floor(p.pool) : inactivity.floor;
    if (p.rating <= floor) return p.rating;
    return floor + (p.rating - floor) * 0.5 ** (R.penaltyDays(from, day) / inactivity.halfLifeDays);
  }
  function applyInactivity(p, day) {
    const rating = penalized(p, day);
    if (rating === null) return;
    p.rating = rating;
    p.penalizedUntil = day;
  }

  const rdMax = (pool) => (DOUBLES.has(pool) ? R.DOUBLES_RD_MAX : R.RD_MAX);

  // A new doubles player's start rating from their singles rating, if they have played singles
  // (mixed doubles: the singles discipline they have played most); otherwise null.
  const SINGLES_OF = { mensDoubles: ["men"], womensDoubles: ["women"], mixedDoubles: ["men", "women"] };
  function singlesSeed(pool, side) {
    const singles = (SINGLES_OF[pool] ?? []).map((sp) => players[sp].get(side.id)).filter(Boolean).sort((a, b) => b.matches - a.matches)[0];
    return singles ? R.doublesSeed(singles.rating) : null;
  }
  // The class's start rating; players from foreign clubs (no Norwegian region), and players new in a
  // Profixio tournament (match keys "TP…"), start higher
  function classStart(level, pool, side, source) {
    const start = startRating(level, pool);
    const foreign = foreignBonus != null && side.club && !side.club.includes("/") && regionOf(side.club) === null;
    const bonus = source.startsWith("TP") ? Math.max(profixioBonus ?? 0, foreign ? foreignBonus : 0) : foreign ? foreignBonus : 0;
    return bonus ? Math.min(R.P0, start + bonus * R.unitOf(pool)) : start;
  }

  function getPlayer(pool, side, level, day, source) {
    let p = players[pool].get(side.id);
    if (!p) {
      // seedRating(pool, side, level, players) can override the start rating (experiments)
      const start = Math.max(minRating(pool), seedRating?.(pool, side, level, players) ?? singlesSeed(pool, side) ?? classStart(level, pool, side, source));
      const week = weekStart(day);
      p = { id: side.id, pool, rating: start, rd: rdMax(pool), rdDay: day, start, peak: start, matches: 0, wins: 0, draws: 0, losses: 0, firstPlayed: day, firstWeek: week, nextWeek: week, weekly: [], weeklyExact: [], weeklyMatches: [], log: [], clubs: [], returning: 0 };
      players[pool].set(side.id, p);
    }
    p.name = side.name;
    // Tournament entries use the membership club; league teams can belong to another club
    // ("Kristiansand 2", or combined teams like "Tromsø/Bygdø").
    if (source.startsWith("T")) {
      if (side.club) [p.tournamentClub, p.tournamentDay] = [side.club, day];
    } else if (side.club && !side.club.includes("/")) {
      [p.leagueClub, p.leagueDay] = [clubName(side.club), day];
      p.leagueMove = movedTo(side.id, p.leagueClub, day);
    }
    // Club history for the rating graph: [week index, club] whenever the club changes. The last
    // tournament's club for 12 months, unless they have since played a league match for the club they
    // are registered with, and enter no tournament for another club after it: then they have moved there.
    const recent = p.tournamentDay && (toTime(day) - toTime(p.tournamentDay)) / DAY_MS <= TOURNAMENT_CLUB_DAYS;
    const moved = p.leagueDay > p.tournamentDay && p.leagueMove;
    const club = (recent && !moved ? p.tournamentClub : p.leagueClub) ?? p.tournamentClub;
    if (club && club !== p.clubs.at(-1)?.[1]) {
      const index = Math.round((toTime(weekStart(day)) - toTime(p.firstWeek)) / (7 * DAY_MS));
      if (p.clubs.at(-1)?.[0] === index) p.clubs.pop(); // changed within the same week: keep the last
      if (club !== p.clubs.at(-1)?.[1]) p.clubs.push([index, club]);
    }
    return p;
  }

  // Record the rating at the end of every week before `week` that hasn't been recorded yet: rounded
  // (the history), and exact with the matches played so far (to rank by, as the current ranking)
  function closeWeeks(p, week) {
    if (!keepWeekly) return;
    for (; p.nextWeek < week; p.nextWeek = addDays(p.nextWeek, 7)) {
      applyInactivity(p, addDays(p.nextWeek, 7));
      p.weekly.push(Math.round(p.rating));
      p.weeklyExact.push(p.rating);
      p.weeklyMatches.push(p.matches);
    }
  }

  function rate(g) {
    const sides = [g.side1, g.side2].map((side) => side.map((player) => getPlayer(g.pool, player, g.level, g.day, g.source)));
    const all = sides.flat();
    const week = weekStart(g.day);
    for (const p of all) {
      const away = p.lastPlayed ? (toTime(g.day) - toTime(p.lastPlayed)) / DAY_MS : 0;
      if (away >= RETURN_GAP_DAYS) {
        p.returning = RETURN_MATCHES;
        p.returnInfo = [p.rating, away];
      }
      closeWeeks(p, week);
      applyInactivity(p, g.day);
    }

    // A doubles side plays at the average of its two players' ratings (R.sideRating), on the doubled
    // doubles scale: a pair whose players are each 200 points better is a 200-point favourite.
    const teamRating = (side) => R.sideRating(side.map((p) => p.rating));
    const ea = expectedScore(teamRating(sides[0]) + (homeAdvantage?.(g) ?? 0), teamRating(sides[1]), g.pool);
    onGame?.(g, sides[0], sides[1], ea);
    const decisive = g.s !== 0.5;
    const settled = all.every((p) => p.matches >= CALIBRATION_MIN_MATCHES);
    if (g.day >= CALIBRATION_FROM && decisive && settled) {
      const c = calibration[g.pool];
      c.n++;
      if ((ea > 0.5) === (g.s === 1)) c.correct++;
      c.logLoss -= Math.log(g.s === 1 ? ea : 1 - ea);
    }
    // Per side: its players, expected score, actual score and set scores from its own side.
    const flip = (sets) => sets.map(([x, y]) => [y, x]);
    const perSide = [
      { players: sides[0], opponents: sides[1], e: ea, s: g.s, sets: g.sets },
      { players: sides[1], opponents: sides[0], e: 1 - ea, s: 1 - g.s, sets: flip(g.sets) },
    ];
    for (const { players: side, e, s } of perSide) {
      for (const p of side) {
        if (!p.returning) continue;
        p.returning--;
        returns.n++;
        returns.surprise += s - e;
        returns.items.push([...p.returnInfo, s - e]);
        returns.logLoss -= decisive ? Math.log(s === 1 ? e : 1 - e) : 0;
      }
    }

    const doubles = DOUBLES.has(g.pool);
    const crossRegion = g.crossRegion ? crossRegionK : 1;
    const junior = !g.level.junior ? 1 : typeof juniorK === "function" ? juniorK(g.level) : juniorK;
    const k =
      (doubles ? doublesKappa : kappa) * junior *
      levelWeight(g.level) * marginWeight(g.sets, g.s, g) * R.covidK(g.day) * crossRegion * (kMultiplier?.(g) ?? 1);

    // Uncertainty: grows with time since the last match, shrinks with this match (from pre-match
    // values). In doubles each player is measured against the opposing side's rating and the
    // uncertainty of that rating (on the scale of the expected score: R.rdAfterMatch).
    for (const p of all) p.rd = R.rdAfterTime(p.rd, (toTime(g.day) - toTime(p.rdDay)) / DAY_MS, rdMax(g.pool));
    const certain = all.every((p) => p.rd <= UPSET_MAX_RD[DOUBLES.has(g.pool) ? "doubles" : "singles"]);
    // The deviation of a side's rating (in doubles, of the average of two)
    const teamRd = (side) => Math.sqrt(side.reduce((sum, p) => sum + p.rd ** 2, 0)) / side.length;
    const rdAfter = perSide.map(({ players: side, opponents }) =>
      side.map((p) => R.rdAfterMatch(teamRating(side), p.rd, teamRating(opponents), teamRd(opponents), g.pool))
    );

    // Rating changes: a side's change K·(S − E) is shared between its players, by each one's
    // uncertainty (RD²) or equally, then scaled by each player's own m(R).
    for (const side of perSide) {
      const variance = side.players.reduce((sum, p) => sum + p.rd ** 2, 0);
      side.changes = side.players.map((p) => {
        const share = !doubles ? 1 : doublesSplit === "rd" ? p.rd ** 2 / variance : 1 / side.players.length;
        return k * share * ratingMultiplier(p.rating, g.pool) * (playerMultiplier?.(p, g, side.opponents) ?? 1) * (side.s - side.e);
      });
    }
    perSide.forEach((side, i) => side.players.forEach((p, j) => ([p.rd, p.rdDay] = [rdAfter[i][j], g.day])));

    if (keepWeekly && decisive && settled && certain) {
      const [winner, loser] = g.s === 1 ? perSide : [perSide[1], perSide[0]];
      if (winner.e < 0.5) {
        // rating: before the match; change: what the match gained or cost them
        const refs = (side) => side.players.map((p, j) => ({
          id: anonymous(p.id) ? null : p.id, name: p.name, rating: Math.round(p.rating), change: Math.round(side.changes[j] * 10) / 10, club: p.clubs.at(-1)?.[1] ?? null,
        }));
        if (!upsets.has(week)) upsets.set(week, []);
        upsets.get(week).push({
          day: g.day, pool: g.pool, event: g.event, key: g.key,
          winChance: Math.round(winner.e * 1000) / 1000,
          winners: refs(winner),
          losers: refs(loser),
          score: winner.sets.map((x) => x.join("-")).join(", "),
        });
      }
    }

    if (keepWeekly && g.source.startsWith("L")) {
      const matchId = Number(g.source.slice(1));
      if (!leagueGames.has(matchId)) leagueGames.set(matchId, {});
      const winnerChance = g.s === 1 ? ea : 1 - ea;
      leagueGames.get(matchId)[g.order] = {
        winChance: Math.round(ea * 1000) / 1000,
        upset: decisive && settled && certain && winnerChance < 0.5,
        ...Object.fromEntries(perSide.map((side, i) => [`side${i + 1}`, side.players.map((p, j) => ({ id: p.id, rating: Math.round(p.rating), change: Math.round(side.changes[j] * 10) / 10 }))])),
      };
    }

    if (keepWeekly) {
      // club: the club the player played for at the time (their club history, as for the upsets)
      // id null for a player without a page (shown without a link)
      const ref = (p) => ({ id: anonymous(p.id) ? null : p.id, name: p.name, rating: Math.round(p.rating), club: p.clubs.at(-1)?.[1] ?? null });
      for (const side of perSide) {
        side.players.forEach((p, j) => {
          p.log.push({
            day: g.day, event: g.event, key: g.key,
            partner: doubles ? ref(side.players[1 - j]) : null,
            opponents: side.opponents.map(ref),
            rating: Math.round(p.rating), change: Math.round(side.changes[j] * 10) / 10, result: side.s, winChance: Math.round(side.e * 1000) / 1000,
            score: side.sets.map((x) => x.join("-")).join(", "),
            // Only matches between players with settled ratings count as biggest wins and losses.
            settled,
            margin: R.pointMargin(side.sets),
          });
        });
      }
    }
    for (const side of perSide) {
      side.players.forEach((p, j) => {
        // The peak rating leaves out the warm-up seasons: at a player's first match from R.SETTLED_FROM
        // it starts again from the rating they carried in. Players who only played in the warm-up keep
        // their peak from then.
        if (!p.peakSettled && g.day >= R.SETTLED_FROM) {
          p.peakSettled = true;
          p.peak = p.rating;
        }
        if (ratingPeriod) pending.push([p, g.pool, side.changes[j]]);
        else p.rating = Math.max(minRating(g.pool), p.rating + side.changes[j]);
        p.peak = Math.max(p.peak, p.rating);
        p.matches++;
        if (side.s === 1) p.wins++;
        else if (side.s === 0) p.losses++;
        else p.draws++;
        p.lastPlayed = g.day;
      });
    }
    // Doubles pulled towards singles (R.DOUBLES_PULL) for players with few doubles matches
    if (doubles && doublesPull) {
      for (const p of all) {
        if (p.matches >= doublesPull.matches) continue;
        const singles = (SINGLES_OF[g.pool] ?? []).map((sp) => players[sp].get(p.id)).filter(Boolean).sort((a, b) => b.matches - a.matches)[0];
        if (!singles) continue;
        const pull = doublesPull.share * (R.doublesSeed(singles.rating) - p.rating);
        p.rating += pull;
        // The match's log entry shows the pull beside the match's own change
        if (keepWeekly && Math.abs(pull) >= 0.05) p.log.at(-1).pull = Math.round(pull * 10) / 10;
      }
    }
    if (afterMatch) for (const p of all) afterMatch(p, g, players);
  }

  // Rating periods (experiments): with ratingPeriod(game) a key, every game with the same key is
  // rated from the ratings before the first of them, and the changes are applied together after
  // the last (e.g. a whole tournament or tie at once)
  const pending = [];
  let period = null;
  const flush = () => {
    for (const [p, pool, change] of pending) {
      p.rating = Math.max(minRating(pool), p.rating + change);
      p.peak = Math.max(p.peak, p.rating);
    }
    pending.length = 0;
  };

  // A league match not rated (previews): each side's chance from the players' ratings at that point
  // (with the not playing penalty up to its day), changing nothing. A golden set is one set, so its
  // chance is a set's (R.setChance), not a match's. No chance when a player has no rating there yet.
  function preview(g) {
    if (!keepWeekly) return;
    const sides = [g.side1, g.side2].map((side) => side.map((pl) => {
      const p = players[g.pool].get(pl.id);
      return p && { id: p.id, rating: penalized(p, g.day) ?? p.rating };
    }));
    const known = sides.flat().every(Boolean);
    const ea = known ? expectedScore(R.sideRating(sides[0].map((p) => p.rating)) + (homeAdvantage?.(g) ?? 0), R.sideRating(sides[1].map((p) => p.rating)), g.pool) : null;
    const matchId = Number(g.source.slice(1));
    if (!leagueGames.has(matchId)) leagueGames.set(matchId, {});
    leagueGames.get(matchId)[g.golden ? "golden" : g.order] = {
      preview: true,
      winChance: ea === null ? null : Math.round((g.golden ? R.setChance(ea) : ea) * 1000) / 1000,
      ...Object.fromEntries(sides.map((side, i) => [`side${i + 1}`, side.filter(Boolean).map((p) => ({ id: p.id, rating: Math.round(p.rating) }))])),
    };
  }

  let next = 0;
  for (const g of games) {
    for (; next < previews.length && byPlayingOrder(previews[next], g) < 0; next++) preview(previews[next]);
    if (ratingPeriod && ratingPeriod(g) !== period) {
      flush();
      period = ratingPeriod(g);
    }
    rate(g);
  }
  for (; next < previews.length; next++) preview(previews[next]);
  flush();

  const today = new Date().toISOString().slice(0, 10);
  const thisWeek = weekStart(today);
  // The last week a player who last played on `day` is still active at its end (as for the weekly
  // ranks: counted from the end of the week played, Covid-adjusted), at most the current week
  const lastActiveWeek = (day) => {
    const played = addDays(weekStart(day), 7);
    let week = weekStart(day);
    while (week < thisWeek && R.inactiveDays(played, addDays(week, 14)) <= R.RANKING_ACTIVE_DAYS) week = addDays(week, 7);
    return week;
  };
  for (const [pool, map] of Object.entries(players)) {
    for (const p of map.values()) {
      // Weekly series run on while the player is active, with the rating staying the same.
      // Ratings above the floor keep decaying while inactive, so those run to the current week.
      const floor = typeof inactivity.floor === "function" ? inactivity.floor(pool) : inactivity.floor;
      const decays = inactivity.halfLifeDays && p.rating > floor;
      closeWeeks(p, addDays(decays ? thisWeek : lastActiveWeek(p.lastPlayed), 7));
      applyInactivity(p, today);
      p.rd = R.rdAfterTime(p.rd, (toTime(today) - toTime(p.rdDay)) / DAY_MS, rdMax(pool));
    }
  }
  return { players, calibration, returns, upsets, leagueGames };
}

// Each player's club in badmintonportalen's player register (current as of the last fetch-players.mjs
// run), or the one in player-clubs.txt
function registeredClubs() {
  const registered = new Map(
    JSON.parse(readFileSync(`${DIR}data/players.json`, "utf8")).map((p) => [p.id, p.club.trim()])
  );
  for (const [i, raw] of readFileSync(`${DIR}inputs/player-clubs.txt`, "utf8").split("\n").entries()) {
    const line = raw.replace(/\s+#.*$|^#.*$/, "").trim();
    if (!line) continue;
    const m = line.match(/^(\d+)\s+(.+)$/);
    if (!m) console.warn(`player-clubs.txt line ${i + 1}: can't read "${raw.trim()}"`);
    else registered.set(Number(m[1]), m[2].trim());
  }
  return registered;
}

// Ranking order: the exact rating (not the rounded one shown), then the most matches played, then the
// name (Norwegian order), then the id, so players with the same rating keep their order from week to week
export const byRanking = (a, b) => b.rating - a.rating || b.matches - a.matches || a.name.localeCompare(b.name, "nb") || a.id - b.id;

if (import.meta.url === `file://${process.argv[1]}`) {
  const games = collectGames();
  const { players, calibration, returns, upsets, leagueGames } = computeRatings(games, undefined, { previews: leaguePreviews });

  const today = new Date().toISOString().slice(0, 10);
  const round = (x) => Math.round(x * 10) / 10;
  const ratings = {};
  const weekly = {};
  // Club shown for each player: the club registered on badmintonportalen (current as of the last
  // fetch-players.mjs run; or the one in player-clubs.txt), else the last tournament club, else the
  // last league team's club.
  const registered = registeredClubs();
  const clubOf = (p) => registered.get(p.id) || p.tournamentClub || p.leagueClub || null;
  const genders = new Map(JSON.parse(readFileSync(`${DIR}data/players.json`, "utf8")).map((p) => [p.id, p.gender]));
  // Players not in the register: the opposite of most of their mixed doubles partners' genders,
  // else "K" if they have played women's singles or doubles. Marked as inferred.
  const inferred = new Map();
  const partnerVotes = new Map();
  for (const g of games) {
    if (g.pool !== "mixedDoubles") continue;
    for (const side of [g.side1, g.side2]) {
      side.forEach((p, j) => {
        const partner = genders.get(side[1 - j].id);
        if (genders.has(p.id) || !partner) return;
        const votes = partnerVotes.get(p.id) ?? { M: 0, K: 0 };
        votes[partner === "M" ? "K" : "M"]++;
        partnerVotes.set(p.id, votes);
      });
    }
  }
  for (const [id, votes] of partnerVotes) if (votes.M !== votes.K) inferred.set(id, votes.M > votes.K ? "M" : "K");
  for (const pool of ["women", "womensDoubles"]) {
    for (const id of players[pool].keys()) if (!genders.has(id) && !inferred.has(id)) inferred.set(id, "K");
  }
  // Last, a merged player's other ids' (same-players.mjs): after what their matches say, as an id
  // registered again is sometimes under the wrong gender (Mali Elise Eriksen as a man)
  const otherIds = fillFromMerged(new Map(genders));
  const genderOf = (id) => genders.get(id) ?? inferred.get(id) ?? otherIds.get(id) ?? null;
  // Fields only used while rating
  const INTERNAL = new Set(["weekly", "weeklyExact", "weeklyMatches", "log", "clubs", "nextWeek", "penalizedUntil", "returning", "returnInfo", "rdDay", "tournamentClub", "tournamentDay", "leagueClub", "leagueDay", "leagueMove", "ranks", "pool", "peakSettled"]);

  // Rankings only include active players (R.isActive) of the pool's gender (R.rankedIn); others get rank null.
  for (const [pool, map] of Object.entries(players)) {
    const list = [...map.values()].sort(byRanking);
    // Mixed doubles ranks men and women separately: every side has one of each, so results
    // can't tell how men's ratings compare to women's. Players of unknown gender get no rank there.
    const separate = pool === "mixedDoubles";
    const ranks = {};
    // Players without a page (anonymous) aren't listed, ranked or counted anywhere
    ratings[pool] = list.filter((player) => !anonymous(player.id)).map((player) => {
      const p = Object.fromEntries(Object.entries(player).filter(([key]) => !INTERNAL.has(key)));
      const active = R.isActive(p.lastPlayed, today);
      const gender = genderOf(p.id);
      const rankGroup = separate ? gender : "all";
      const rank = active && R.rankedIn(pool, gender) ? (ranks[rankGroup] = (ranks[rankGroup] ?? 0) + 1) : null;
      // gender: "M" or "K" (kvinne) from badmintonportalen's player register, or inferred
      // (genderInferred) for players not in it; null if unknown.
      // plusMinus: 95% range, rating ± 2·RD
      return {
        rank, ...p, club: clubOf(player), gender, genderInferred: inferred.has(p.id), active,
        rating: round(p.rating), rd: Math.round(p.rd), plusMinus: Math.round(2 * p.rd), peak: round(p.peak),
      };
    });
    // clubs: [week index, club] from the week the player started playing for that club
    weekly[pool] = Object.fromEntries(list.filter((p) => !anonymous(p.id)).map((p) => [p.id, { from: p.firstWeek, ratings: p.weekly, clubs: p.clubs }]));
  }

  // Strongest clubs: weighted average of each club's best ranked players or pairs (CLUB_STRENGTH).
  // From the ranked players per pool, best first, each with their club. Also run on last week's
  // players for the movement in the club rankings, so both weeks are ranked the same way.
  function rankClubs(rankedByPool) {
    const clubs = {};
    for (const [pool, ranked] of Object.entries(rankedByPool)) {
      const byClub = Map.groupBy(ranked.filter((p) => p.club), (p) => p.club); // best first
      const replacement = replacementRating(pool, ranked);
      clubs[pool] = [...byClub]
        .map(([club, members]) => {
          const { strength, filled } = clubStrength(pool, members, replacement);
          return {
            club,
            strength: round(strength),
            players: members.length,
            // The players or pairs counted, best first
            top: filled.map((slot) => slot.map(({ id, name, rating, gender }) => ({ id, name, rating, gender }))),
          };
        })
        .sort((a, b) => b.strength - a.strength)
        .map((c, i) => ({ rank: i + 1, ...c }));
    }
    // Combined, for clubs listed in all five pools: the average of a club's standard score in each pool
    // (its strength minus the mean of those clubs, divided by their standard deviation). Ratings in
    // different pools are separate scales with different spreads, so each pool counts equally this way.
    const poolNames = Object.keys(clubs);
    const byPool = Object.fromEntries(poolNames.map((pool) => [pool, new Map(clubs[pool].map((c) => [c.club, c]))]));
    const listed = clubs.men.filter((m) => poolNames.every((pool) => byPool[pool].has(m.club))).map((m) => m.club);
    const zScore = Object.fromEntries(poolNames.map((pool) => [pool, standardScore(listed.map((club) => byPool[pool].get(club).strength))]));
    clubs.combined = clubs.men
      .filter((m) => listed.includes(m.club))
      .map((m) => {
        const entries = poolNames.map((pool) => [pool, byPool[pool].get(m.club)]);
        // Ranked players across the pools, each counted once
        const ids = new Set(poolNames.flatMap((pool) => rankedByPool[pool].filter((p) => p.club === m.club).map((p) => p.id)));
        return {
          club: m.club,
          score: Math.round((100 * entries.reduce((sum, [pool, c]) => sum + zScore[pool](c.strength), 0)) / entries.length) / 100,
          players: ids.size,
          pools: Object.fromEntries(entries.map(([pool, c]) => [pool, { rank: c.rank, strength: c.strength, players: c.players }])),
        };
      })
      .sort((a, b) => b.score - a.score)
      .map((c, i) => ({ rank: i + 1, ...c }));
    return clubs;
  }
  const clubs = rankClubs(Object.fromEntries(Object.entries(ratings).map(([pool, list]) => [pool, list.filter((p) => p.rank !== null)])));
  const poolNames = Object.keys(clubs).filter((pool) => pool !== "combined");

  // Scores to review, newest first, as lines ready to copy into corrections.txt. A tournament where
  // more than a fifth of the scores break the set formats played its own format (e.g. Sandefjord SaBK
  // Open and Vestre Aker Fjærfest 2015); its scores are left out.
  const sourceOf = (r) => r.key.split(" ")[0].split(".")[0];
  const impossible = Map.groupBy(suspicious.filter((r) => r.reason.startsWith("impossible")), sourceOf);
  const ownFormat = new Set([...impossible].filter(([source, list]) => list.length > 0.2 * checked.get(source)).map(([source]) => source));
  const review = suspicious.filter((r) => !(r.reason.startsWith("impossible") && ownFormat.has(sourceOf(r)))).sort((a, b) => b.day.localeCompare(a.day));
  writeFileSync(`${DIR}data/suspicious-scores.txt`, suspiciousReport(review));

  // Club history: each club's strength (the same CLUB_STRENGTH as the club ranking) at the end
  // of every week, from the ranked players who played for it at the time. A player counts for a
  // club in a week if they were active at its end (R.isActive, Covid-adjusted), under the club of
  // their club history for that week. Written per club (NBF club id) to data/club-history/<id>.json.
  const firstWeek = Object.values(players).flatMap((map) => [...map.values()].map((p) => p.firstWeek)).sort()[0];
  const weekCount = Math.round((toTime(weekStart(today)) - toTime(firstWeek)) / (7 * DAY_MS)) + 1;
  // "Since last week" in the rankings: the newest week's results against the end of the week before
  // it. Matches are played Friday to Sunday, so the newest week is the current one from Saturday (that
  // night's run has Friday's matches) and the one that just ended from Monday to Friday, so the
  // weekend's changes build up over the weekend and stay until the next one starts.
  const weekday = new Date(`${today}T00:00:00Z`).getUTCDay(); // 0 Sunday … 6 Saturday
  const baseWeek = weekCount - (weekday === 6 || weekday === 0 ? 2 : 3);
  const weekIndexCache = new Map();
  const weekIndex = (day) => {
    let index = weekIndexCache.get(day);
    if (index === undefined) {
      index = Math.round((toTime(weekStart(day)) - toTime(firstWeek)) / (7 * DAY_MS));
      weekIndexCache.set(day, index);
    }
    return index;
  };
  // Covid-adjusted days without playing from the first week to the end of each week, so the time
  // between two weeks is a subtraction (same as R.inactiveDays)
  const activityClock = Array.from({ length: weekCount }, (_, w) => R.inactiveDays(firstWeek, addDays(firstWeek, (w + 1) * 7)));
  const clubHistory = new Map(); // club -> { pool: { strength: [], rank: [], top: [] } }
  const playerNames = new Map(); // id -> name, for the players counted in the club history
  const clubCounts = {}; // pool -> clubs with a strength per week
  // The players or pairs counted for a club's strength, as periods [week, [[id], [id, id], ...]]
  // (best first) that start whenever they change
  const addTop = (top, w, filled) => {
    for (const slot of filled) for (const m of slot) playerNames.set(m.id, m.name);
    const ids = filled.map((slot) => slot.map((m) => m.id));
    if (JSON.stringify(top.at(-1)?.[1]) !== JSON.stringify(ids)) top.push([w, ids]);
  };
  const rankCounts = {}; // pool -> ranked players per week (mixed doubles: per gender)
  const lastWeekActive = {}; // pool -> the active players at the end of baseWeek, with their rating then
  for (const [pool, map] of Object.entries(players)) {
    // week -> club -> [{ rating, gender }]
    const byWeek = Array.from({ length: weekCount }, () => new Map());
    // week -> every active player, for the weekly national ranks
    const activeByWeek = Array.from({ length: weekCount }, () => []);
    lastWeekActive[pool] = activeByWeek[baseWeek] ?? [];
    for (const p of map.values()) {
      const offset = weekIndex(p.firstWeek);
      const playedWeeks = [...new Set(p.log.map((m) => weekIndex(m.day)))].sort((a, b) => a - b);
      // Only players ranked in the pool by gender count for the weekly ranks and club strengths
      if (!R.rankedIn(pool, genderOf(p.id)) || anonymous(p.id)) continue;
      const gender = pool === "mixedDoubles" ? genderOf(p.id) : null;
      let played = 0; // index into playedWeeks of the last week played up to w
      let club = 0; // index into p.clubs
      for (let w = playedWeeks[0]; w < weekCount; w++) {
        while (playedWeeks[played + 1] <= w) played++;
        // Active: played within RANKING_ACTIVE_DAYS (Covid-adjusted) of the end of week w
        if (activityClock[w] - activityClock[playedWeeks[played]] > R.RANKING_ACTIVE_DAYS) {
          if (played === playedWeeks.length - 1) break;
          continue;
        }
        // After the last recorded week the rating stays the same within the active window.
        const rating = p.weekly[w - offset] ?? p.weekly.at(-1) ?? p.rating;
        // To rank by: the exact rating and the matches played by then (as the current ranking)
        const order = { id: p.id, name: p.name, rating: p.weeklyExact[w - offset] ?? p.weeklyExact.at(-1) ?? p.rating, matches: p.weeklyMatches[w - offset] ?? p.weeklyMatches.at(-1) ?? p.matches };
        activeByWeek[w].push({ p, rating, gender, order });
        while (p.clubs[club + 1]?.[0] <= w - offset) club++;
        const name = p.clubs[club]?.[1];
        if (!name) continue;
        const members = byWeek[w].get(name) ?? [];
        members.push({ id: p.id, name: p.name, rating, gender });
        byWeek[w].set(name, members);
      }
    }
    // Weekly national rank: active players by their rating at the end of the week, in the same order
    // as the rankings (byRanking; mixed doubles: men and women separately). The current week is the ranking itself.
    const separate = pool === "mixedDoubles";
    rankCounts[pool] = separate ? { M: Array(weekCount).fill(0), K: Array(weekCount).fill(0) } : Array(weekCount).fill(0);
    const currentRank = new Map(ratings[pool].map((r) => [r.id, r]));
    activeByWeek.forEach((list, w) => {
      if (w === weekCount - 1) return;
      const groups = separate ? Object.entries(Object.groupBy(list.filter((x) => x.gender), (x) => x.gender)) : [[null, list]];
      for (const [gender, members] of groups) {
        members.sort((a, b) => byRanking(a.order, b.order));
        members.forEach(({ p }, i) => ((p.ranks ??= [])[w - weekIndex(p.firstWeek)] = i + 1));
        if (gender) rankCounts[pool][gender][w] = members.length;
        else rankCounts[pool][w] = members.length;
      }
    });
    for (const p of map.values()) {
      const now = currentRank.get(p.id);
      if (now?.rank) (p.ranks ??= [])[weekCount - 1 - weekIndex(p.firstWeek)] = now.rank;
      else if (p.ranks) p.ranks.length = Math.min(p.ranks.length, weekCount - 1 - weekIndex(p.firstWeek));
      if (now?.rank) {
        if (separate) rankCounts[pool][now.gender][weekCount - 1]++;
        else rankCounts[pool][weekCount - 1]++;
      }
      // ranks[i]: rank at the end of week from + 7*i days, null while not ranked
      if (p.ranks) weekly[pool][p.id].ranks = Array.from(p.ranks, (r) => r ?? null);
    }

    clubCounts[pool] = [];
    byWeek.forEach((byClub, w) => {
      const strengths = [];
      const replacement = replacementRating(pool, activeByWeek[w]);
      for (const [name, members] of byClub) {
        members.sort((a, b) => b.rating - a.rating);
        const result = clubStrength(pool, members, replacement);
        if (result) strengths.push([name, Math.round(result.strength), result.filled]);
      }
      strengths.sort((a, b) => b[1] - a[1]);
      clubCounts[pool][w] = strengths.length;
      strengths.forEach(([name, strength, filled], i) => {
        const history = clubHistory.get(name) ?? {};
        history[pool] ??= { strength: Array(weekCount).fill(null), rank: Array(weekCount).fill(null), top: [] };
        history[pool].strength[w] = strength;
        history[pool].rank[w] = i + 1;
        addTop(history[pool].top, w, filled);
        clubHistory.set(name, history);
      });
    });
  }
  // The current week is the club ranking itself, so the history ends on the strength and rank shown
  // with it. That ranking uses each player's registered club, so a recent club change shows up as
  // a step in the last week.
  const now = weekCount - 1;
  for (const [pool, ranked] of Object.entries(clubs)) {
    if (pool === "combined") continue;
    for (const history of clubHistory.values()) {
      if (history[pool]) {
        history[pool].strength[now] = history[pool].rank[now] = null;
        history[pool].top = history[pool].top.filter(([w]) => w < now);
      }
    }
    clubCounts[pool][now] = ranked.length;
    for (const c of ranked) {
      const history = clubHistory.get(c.club) ?? {};
      history[pool] ??= { strength: Array(weekCount).fill(null), rank: Array(weekCount).fill(null), top: [] };
      history[pool].strength[now] = Math.round(c.strength);
      history[pool].rank[now] = c.rank;
      addTop(history[pool].top, now, c.top);
      clubHistory.set(c.club, history);
    }
  }

  // Combined history: per week, the same average standard score as the combined ranking, among
  // the clubs with a strength in all five pools that week. The current week is that ranking itself.
  clubCounts.combined = [];
  const histories = [...clubHistory.entries()];
  for (let w = 0; w < weekCount; w++) {
    const listed = histories.filter(([, h]) => poolNames.every((pool) => h[pool]?.strength[w] != null));
    clubCounts.combined[w] = listed.length;
    if (listed.length < 2) continue;
    const scores = new Map(listed.map(([name]) => [name, 0]));
    for (const pool of poolNames) {
      const values = listed.map(([, h]) => h[pool].strength[w]);
      const mean = values.reduce((a, b) => a + b, 0) / values.length;
      const sd = Math.sqrt(values.reduce((a, b) => a + (b - mean) ** 2, 0) / values.length) || 1;
      for (const [name, h] of listed) scores.set(name, scores.get(name) + (h[pool].strength[w] - mean) / sd / poolNames.length);
    }
    [...scores].sort((a, b) => b[1] - a[1]).forEach(([name, score], i) => {
      const history = clubHistory.get(name);
      history.combined ??= { strength: Array(weekCount).fill(null), rank: Array(weekCount).fill(null) };
      history.combined.strength[w] = Math.round(score * 100) / 100;
      history.combined.rank[w] = i + 1;
    });
  }
  for (const history of clubHistory.values()) {
    if (history.combined) history.combined.strength[now] = history.combined.rank[now] = null;
  }
  clubCounts.combined[now] = clubs.combined.length;
  for (const c of clubs.combined) {
    const history = clubHistory.get(c.club);
    history.combined ??= { strength: Array(weekCount).fill(null), rank: Array(weekCount).fill(null) };
    history.combined.strength[now] = c.score;
    history.combined.rank[now] = c.rank;
  }

  // Since last week, for the rankings: each ranked player's and club's rank at the end of baseWeek
  // (the week before the newest one; null if they weren't ranked then), and the rating (club:
  // strength; combined: score) gained or lost since then (null for players who started after it)
  for (const [pool, map] of Object.entries(players)) {
    for (const entry of ratings[pool]) {
      if (entry.rank === null) continue;
      const p = map.get(entry.id);
      const week = baseWeek - weekIndex(p.firstWeek);
      entry.previousRank = p.ranks?.[week] ?? null;
      // A week without matches keeps the last recorded rating (as for the weekly ranks)
      const before = week < 0 ? null : (p.weekly[week] ?? p.weekly.at(-1) ?? null);
      // Weekly ratings are the exact rating rounded, so compare with it the same way (not the
      // entry's rating, already rounded to a decimal)
      entry.ratingChange = before === null ? null : Math.round(p.rating) - before;
    }
  }
  // Clubs: the club ranking at the end of baseWeek made the same way as the current one (each player's
  // registered club, the ranked players then with their rating then), not from the club history,
  // which follows the club played for
  const lastWeek = rankClubs(
    Object.fromEntries(
      Object.entries(lastWeekActive).map(([pool, list]) => [
        pool,
        list.map(({ p, rating }) => ({ id: p.id, name: p.name, rating, gender: genderOf(p.id), club: clubOf(p) })).sort((a, b) => b.rating - a.rating),
      ]),
    ),
  );
  for (const [pool, ranked] of Object.entries(clubs)) {
    const before = new Map(lastWeek[pool].map((c) => [c.club, c]));
    for (const c of ranked) {
      c.previousRank = before.get(c.club)?.rank ?? null;
      if (pool !== "combined") c.strengthChange = before.has(c.club) ? Math.round(c.strength - before.get(c.club).strength) : null;
    }
  }
  // The combined score gained or lost: last week's strengths scored against this week's clubs (each
  // pool's mean and standard deviation now), so it comes from the club's own strengths only, not from
  // the other clubs moving; both scores rounded to hundredths, as shown. Null if not listed last week.
  {
    const poolNames = Object.keys(clubs).filter((pool) => pool !== "combined");
    const now = Object.fromEntries(poolNames.map((pool) => [pool, new Map(clubs[pool].map((c) => [c.club, c.strength]))]));
    const then = Object.fromEntries(poolNames.map((pool) => [pool, new Map(lastWeek[pool].map((c) => [c.club, c.strength]))]));
    const listedThen = new Set(lastWeek.combined.map((c) => c.club));
    const scale = Object.fromEntries(poolNames.map((pool) => [pool, standardScore(clubs.combined.map((c) => now[pool].get(c.club)))]));
    const score = (strengths, club) => Math.round((100 * poolNames.reduce((sum, pool) => sum + scale[pool](strengths[pool].get(club)), 0)) / poolNames.length);
    for (const c of clubs.combined) c.scoreChange = listedThen.has(c.club) ? (score(now, c.club) - score(then, c.club)) / 100 : null;
  }
  // matches: how many were rated, in every pool (the site's numbers: export.mjs meta.json)
  writeFileSync(`${DIR}data/ratings.json`, JSON.stringify({ generatedAt: new Date().toISOString(), matches: games.length, pools: ratings, clubs, clubStrength: Object.fromEntries(Object.entries(CLUB_STRENGTH).map(([pool, c]) => [pool, { ...c, weights: slotWeights(c.slots) }])) }, null, 1));

  // Junior rankings (U19): the matches in junior classes and leagues (level.junior) rated again on
  // their own, with the same rules, so only results between juniors count. Ranked: everyone under 19
  // in the season by birth year (fetch-birth-years.mjs; players without one aren't ranked), so in a
  // season starting in year S everyone born in S - 18 or later, as on badmintonportalen. Active and
  // gender as in the rankings (mixed doubles ranks men and women separately). "Since last week" as
  // there: the ratings and ranks from the junior matches up to the end of baseWeek.
  const birthYears = fillFromMerged(existsSync(`${DIR}data/birth-years.json`) ? JSON.parse(readFileSync(`${DIR}data/birth-years.json`, "utf8")) : {});
  const season = +today.slice(5, 7) >= 7 ? +today.slice(0, 4) : +today.slice(0, 4) - 1;
  const bornFrom = season - (JUNIOR_AGE - 1);
  const juniorGames = games.filter((g) => g.level.junior);
  const baseEnd = addDays(firstWeek, (baseWeek + 1) * 7); // the Monday after baseWeek
  const juniorNow = computeRatings(juniorGames, R.INACTIVITY, { weekly: false }).players;
  const juniorThen = computeRatings(juniorGames.filter((g) => g.day < baseEnd), R.INACTIVITY, { weekly: false }).players;
  // The ranked juniors of a pool on `day`, best first, each with their rank
  function juniorRanking(pool, map, day) {
    const counts = {};
    return [...map.values()]
      .filter((p) => birthYears[p.id] >= bornFrom && R.isActive(p.lastPlayed, day) && R.rankedIn(pool, genderOf(p.id)))
      .sort(byRanking)
      .map((p) => {
        const key = pool === "mixedDoubles" ? genderOf(p.id) : "all";
        return { p, rank: (counts[key] = (counts[key] ?? 0) + 1) };
      });
  }
  const junior = {};
  for (const [pool, map] of Object.entries(juniorNow)) {
    const before = new Map(juniorRanking(pool, juniorThen[pool], addDays(baseEnd, -1)).map(({ p, rank }) => [p.id, rank]));
    junior[pool] = juniorRanking(pool, map, today).map(({ p, rank }) => {
      const then = juniorThen[pool].get(p.id);
      return {
        rank, previousRank: before.get(p.id) ?? null,
        id: p.id, name: p.name, club: clubOf(p), gender: genderOf(p.id), birthYear: birthYears[p.id],
        rating: round(p.rating), ratingChange: then ? Math.round(p.rating) - Math.round(then.rating) : null,
        rd: Math.round(p.rd), plusMinus: Math.round(2 * p.rd), peak: round(p.peak),
        matches: p.matches, wins: p.wins, draws: p.draws, losses: p.losses, firstPlayed: p.firstPlayed, lastPlayed: p.lastPlayed,
      };
    });
  }
  writeFileSync(`${DIR}data/junior.json`, JSON.stringify({ generatedAt: new Date().toISOString(), season, bornFrom, pools: junior }));

  // Combined rankings (combinedRanking), of the rankings and of the junior rankings, with "since last
  // week" from the same lists at the end of baseWeek: the rank then, and the score gained or lost. That
  // is last week's ratings scored against this week's field (each discipline's mean and standard
  // deviation now), so it comes from the player's own ratings only: the others moving, starting or
  // stopping shifts everyone's score a little, which shows in the rank instead. Both scores rounded to
  // hundredths, as shown; null if not in last week's list.
  function combined(now, then, inactiveRating) {
    const current = combinedRanking(now, inactiveRating);
    const before = combinedRanking(then, inactiveRating);
    const own = combinedRanking(then, inactiveRating, Object.fromEntries(Object.entries(current).map(([gender, { scales }]) => [gender, scales])));
    return Object.fromEntries(
      Object.entries(current).map(([gender, { list }]) => {
        const previous = new Map(before[gender].list.map((p) => [p.id, p.rank]));
        const ownThen = new Map(own[gender].list.map((p) => [p.id, p.score]));
        const hundredths = (x) => Math.round(x * 100);
        return [
          gender,
          list.map(({ rank, id, entries, score }) => ({
            rank, previousRank: previous.get(id) ?? null,
            id, name: entries.find(Boolean).name, club: entries.find(Boolean).club, gender,
            score: hundredths(score) / 100,
            scoreChange: previous.has(id) ? (hundredths(score) - hundredths(ownThen.get(id))) / 100 : null,
            matches: entries.reduce((sum, e) => sum + (e?.matches ?? 0), 0), // in the disciplines ranked in, together
            lastPlayed: entries.filter(Boolean).map((e) => e.lastPlayed).sort().at(-1),
            // Each discipline's rank and rating; an inactive rating counted has rank null and the day
            // last played; null: none counted
            pools: Object.fromEntries(
              COMBINED_POOLS[gender].map((pool, i) => {
                const e = entries[i];
                return [pool, !e ? null : e.rank === null ? { rank: null, rating: e.rating, lastPlayed: e.lastPlayed } : { rank: e.rank, rating: e.rating }];
              }),
            ),
          })),
        ];
      }),
    );
  }
  // The inactive ratings counted in the combined rankings: from adult play only (19 or older that
  // year, or birth year unknown). A junior's old rating is far below their level when they come back
  // (see pipeline/README.md, Not playing penalty), so a discipline last played as a junior counts as
  // never played. Last week's list uses the same ones (the not playing penalty only moves them a little in a week).
  const seniorRatings = Object.fromEntries(Object.entries(ratings).map(([pool, list]) => [pool, new Map(list.map((p) => [p.id, p]))]));
  const inactiveRating = (pool, id) => {
    const p = seniorRatings[pool].get(id);
    const age = birthYears[id] ? +p?.lastPlayed.slice(0, 4) - birthYears[id] : null;
    return p && p.rank === null && (age === null || age >= JUNIOR_AGE) ? p : null;
  };
  const seniorThen = Object.fromEntries(Object.entries(lastWeekActive).map(([pool, list]) => [pool, list.map(({ p, rating, gender }) => ({ id: p.id, rating, gender }))]));
  const juniorBefore = Object.fromEntries(
    Object.entries(juniorThen).map(([pool, map]) => [pool, juniorRanking(pool, map, addDays(baseEnd, -1)).map(({ p }) => ({ id: p.id, rating: p.rating, gender: genderOf(p.id) }))]),
  );
  writeFileSync(
    `${DIR}data/combined.json`,
    JSON.stringify({
      generatedAt: new Date().toISOString(),
      senior: combined(Object.fromEntries(Object.entries(ratings).map(([pool, list]) => [pool, list.filter((p) => p.rank !== null)])), seniorThen, inactiveRating),
      junior: combined(junior, juniorBefore),
    }),
  );

  // Per club file, keyed by NBF club id (clubs no longer in the club list have no club page).
  // Each pool keeps only the weeks from its first to its last value: `from` is that first week's
  // Monday; strength[i], rank[i] and clubs[i] (clubs ranked that week) are for week from + 7*i days.
  // `combined` is the combined score (average standard score) instead of a strength.
  mkdirSync(`${DIR}data/club-history`, { recursive: true });
  for (const c of JSON.parse(readFileSync(`${DIR}data/clubs.json`, "utf8"))) {
    const history = clubHistory.get(c.name);
    if (!history) continue;
    const pools = {};
    const names = {};
    for (const [pool, { strength, rank, top }] of Object.entries(history)) {
      const first = strength.findIndex((x) => x !== null);
      const last = strength.findLastIndex((x) => x !== null);
      // seasons: strength, rank and number of clubs at the last week of each season with a value,
      // for the tables on the club page
      const seasons = new Map();
      for (let w = first; w <= last; w++) {
        if (strength[w] === null) continue;
        const day = addDays(firstWeek, w * 7 + 6);
        const season = +day.slice(5, 7) >= 7 ? +day.slice(0, 4) : +day.slice(0, 4) - 1;
        seasons.set(season, { season, strength: strength[w], rank: rank[w], clubs: clubCounts[pool][w] });
      }
      pools[pool] = {
        from: addDays(firstWeek, first * 7),
        strength: strength.slice(first, last + 1),
        rank: rank.slice(first, last + 1),
        clubs: clubCounts[pool].slice(first, last + 1),
        seasons: [...seasons.values()],
      };
      if (top) {
        // The period that started by the first week, and those after it up to the last
        const start = top.findLastIndex(([w]) => w <= first);
        pools[pool].top = top.slice(Math.max(start, 0)).filter(([w]) => w <= last).map(([w, slots]) => [Math.max(w - first, 0), slots]);
        for (const [, slots] of pools[pool].top) for (const slot of slots) for (const id of slot) names[id] = playerNames.get(id);
      }
    }
    writeFileSync(`${DIR}data/club-history/${c.id}.json`, JSON.stringify({ club: c.name, players: names, pools }));
  }

  // Per player: `from` is the Monday of their first week; ratings[i] is the rating at the end
  // of week from + 7*i days, ranks[i] the national rank then (null while not ranked).
  writeFileSync(`${DIR}data/ratings-weekly.json`, JSON.stringify({ generatedAt: new Date().toISOString(), weekStartsOn: "Monday", pools: weekly }));
  // The same weekly history split per player ({ men: {from, ratings, ranks, clubs}, women: ... }),
  // so the website can load one player's history without reading the whole file.
  // Each history also gets `seasons`: rating, club, rank and number of ranked players at the end of
  // each season (July to June), for the tables on the player page.
  const seasonOf = (day) => (+day.slice(5, 7) >= 7 ? +day.slice(0, 4) : +day.slice(0, 4) - 1);
  function seasonTable(pool, id, history) {
    const offset = weekIndex(history.from);
    const counts = pool === "mixedDoubles" ? rankCounts[pool][genderOf(+id)] ?? [] : rankCounts[pool];
    const length = Math.max(history.ratings.length, history.ranks?.length ?? 0);
    const seasons = new Map();
    let club = 0;
    for (let i = 0; i < length; i++) {
      while (history.clubs[club + 1]?.[0] <= i) club++;
      const season = seasonOf(addDays(history.from, i * 7 + 6));
      const rank = history.ranks?.[i] ?? null;
      seasons.set(season, {
        season,
        rating: history.ratings[i] ?? history.ratings.at(-1),
        club: history.clubs[club]?.[1] ?? null,
        rank,
        ranked: rank ? counts[offset + i] ?? null : null,
      });
    }
    return [...seasons.values()];
  }
  // `peakRank`: the best rank, and the Monday of the first week it was reached, among the weeks ending
  // from R.SETTLED_FROM (the warm-up seasons left out); missing when never ranked since
  function peakRank(history) {
    let best = null;
    (history.ranks ?? []).forEach((rank, i) => {
      if (rank === null || addDays(history.from, i * 7 + 6) < R.SETTLED_FROM || (best && best.rank <= rank)) return;
      best = { rank, week: addDays(history.from, i * 7) };
    });
    return best;
  }
  const byPlayer = new Map();
  for (const [pool, series] of Object.entries(weekly)) {
    for (const [id, history] of Object.entries(series)) {
      const peak = peakRank(history);
      byPlayer.set(id, { ...byPlayer.get(id), [pool]: { ...history, seasons: seasonTable(pool, id, history), ...(peak && { peakRank: peak }) } });
    }
  }
  mkdirSync(`${DIR}data/history`, { recursive: true });
  for (const [id, history] of byPlayer) writeFileSync(`${DIR}data/history/${id}.json`, JSON.stringify(history));
  // Number of ranked players per week (mixed doubles: { M, K }), from the Monday `from`
  writeFileSync(`${DIR}data/rank-counts.json`, JSON.stringify({ from: firstWeek, pools: rankCounts }));

  // A player's rivals over the given pools (all of them, singles or doubles): every match with a
  // point margin, against each opposing player (in doubles both count), with how many were in each discipline.
  // A player's club now, as in the rankings: from any pool they've played in
  const currentClub = (id) => {
    for (const map of Object.values(players)) {
      const p = map.get(id);
      if (p) return clubOf(p);
    }
    return null;
  };
  const SINGLES = ["men", "women"];
  const DOUBLES = ["mensDoubles", "womensDoubles", "mixedDoubles"];
  function rivals(id, pools = Object.keys(players)) {
    const meetings = Object.entries(players)
      .filter(([pool]) => pools.includes(pool))
      .flatMap(([pool, map]) =>
        (map.get(id)?.log ?? []).filter((m) => m.margin !== null).flatMap((m) => m.opponents.filter((o) => o.id !== null).map((o) => ({ ...m, pool, opponent: o }))),
      );
    const byOpponent = Map.groupBy(meetings, (m) => m.opponent.id);
    return [...byOpponent.values()]
      .filter((list) => list.length >= RIVAL_MIN_MATCHES)
      .map((list) => {
        const sum = list.reduce((total, m) => total + m.margin, 0);
        const last = list.reduce((latest, m) => (m.day > latest.day ? m : latest));
        const pools = Object.fromEntries(Object.keys(players).map((pool) => [pool, list.filter((m) => m.pool === pool).length]).filter(([, n]) => n));
        return {
          // Their club now (as in the rankings)
          opponent: { id: last.opponent.id, name: last.opponent.name, club: currentClub(last.opponent.id) },
          matches: list.length,
          wins: list.filter((m) => m.result === 1).length,
          draws: list.filter((m) => m.result === 0.5).length,
          losses: list.filter((m) => m.result === 0).length,
          margin: Math.round((1000 * sum) / list.length) / 1000,
          lastPlayed: last.day,
          pools,
          score: (sum + TYPICAL_MARGIN * RIVAL_PRIOR_MATCHES) / (list.length + RIVAL_PRIOR_MATCHES),
        };
      })
      .sort((a, b) => a.score - b.score || b.matches - a.matches)
      .slice(0, RIVALS)
      .map(({ score: _, ...r }) => r);
  }

  // All matches (newest first; the player page shows the last few and can show all), biggest wins
  // and losses (wins with the lowest win chance, losses with the highest) and the matches that
  // changed the rating most up and down.
  const matches = new Map();
  for (const [pool, map] of Object.entries(players)) {
    for (const p of map.values()) {
      if (anonymous(p.id)) continue;
      const strip = (list) => list.map(({ settled: _, margin: __, ...m }) => m);
      const biggest = (result, sign) =>
        strip(p.log.filter((m) => m.settled && m.result === result).sort((x, y) => sign * (x.winChance - y.winChance) || y.day.localeCompare(x.day)).slice(0, BIGGEST_MATCHES));
      matches.set(p.id, {
        ...matches.get(p.id),
        [pool]: {
          all: strip(p.log.slice().reverse()),
          biggestWins: biggest(1, 1),
          biggestLosses: biggest(0, -1),
          biggestGains: strip([...p.log].sort((x, y) => y.change - x.change || y.day.localeCompare(x.day)).filter((m) => m.change > 0).slice(0, BIGGEST_MATCHES)),
          biggestDrops: strip([...p.log].sort((x, y) => x.change - y.change || y.day.localeCompare(x.day)).filter((m) => m.change < 0).slice(0, BIGGEST_MATCHES)),
        },
      });
    }
  }
  // Rivals over all disciplines, in singles and in doubles, beside the pools (every reader of these
  // files looks pools up by name)
  for (const [id, m] of matches) {
    m.rivals = rivals(id);
    m.singlesRivals = rivals(id, SINGLES);
    m.doublesRivals = rivals(id, DOUBLES);
  }
  mkdirSync(`${DIR}data/matches`, { recursive: true });
  for (const [id, m] of matches) writeFileSync(`${DIR}data/matches/${id}.json`, JSON.stringify(m));

  // Each week's biggest upsets (lowest win chance first; ties: newest first), newest week first.
  // Players' ratings are from before the match.
  const upsetWeeks = [...upsets]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([week, list]) => ({
      week,
      matches: list.sort((x, y) => x.winChance - y.winChance || y.day.localeCompare(x.day)).slice(0, WEEKLY_UPSETS),
    }));
  writeFileSync(`${DIR}data/upsets.json`, JSON.stringify({ generatedAt: new Date().toISOString(), weekStartsOn: "Monday", weeks: upsetWeeks }));
  writeFileSync(`${DIR}data/league-games.json`, JSON.stringify({ generatedAt: new Date().toISOString(), ties: Object.fromEntries(leagueGames) }));

  const perPool = [...Map.groupBy(games, (g) => g.pool)].map(([pool, list]) => `${list.length} ${pool}`);
  console.log(`Rated ${games.length} games (${games[0]?.day} to ${games.at(-1)?.day}): ${perPool.join(", ")}.`);
  console.log(`Skipped: ${skipped.walkover} walkovers, ${skipped.bye} byes, ${skipped.unplayed} unplayed, ${skipped.noPlayer} with a side not fully identified.`);
  const applied = [...corrections.values()].filter((c) => c.used).length;
  console.log(`Corrections: ${applied} of ${corrections.size} in corrections.txt applied (${skipped.removed} matches removed). ${review.length} scores to review in data/suspicious-scores.txt.`);
  console.log(`Draws: ${games.filter((g) => g.s === 0.5).length}, cross-region games: ${games.filter((g) => g.crossRegion).length}`);
  console.log(`Calibration (from ${CALIBRATION_FROM}, all players ${CALIBRATION_MIN_MATCHES}+ matches; coin flip log loss 0.6931):`);
  for (const [pool, c] of Object.entries(calibration)) {
    console.log(
      `  ${pool.padEnd(14)} favourite won ${((100 * c.correct) / c.n).toFixed(1)}% of ${c.n} games, log loss ${(c.logLoss / c.n).toFixed(4)}`
    );
  }
  console.log(
    `Returning players (first ${RETURN_MATCHES} matches after ${RETURN_GAP_DAYS}+ days away): ` +
      `${returns.n} games, scored ${(returns.surprise / returns.n).toFixed(3)} vs expected`
  );
  for (const [pool, list] of Object.entries(ratings)) {
    const active = list.filter((p) => p.active);
    console.log(`\n${pool}: ${list.length} players, ${active.length} ranked (active in the last ${R.RANKING_ACTIVE_DAYS} days). Top ${pool === "mixedDoubles" ? "8 men and 8 women" : 15}:`);
    const top = pool === "mixedDoubles" ? ["M", "K"].flatMap((g) => active.filter((p) => p.gender === g).slice(0, 8)) : active.slice(0, 15);
    top.forEach((p) => console.log(`${String(p.rank).padStart(3)}. ${String(Math.round(p.rating)).padStart(5)} ±${String(p.plusMinus).padEnd(4)} ${p.name} (${p.club}), ${p.matches} matches`));
    console.log(`Strongest clubs (${clubStrengthLabel(CLUB_STRENGTH[pool])}):`);
    clubs[pool]
      .slice(0, 10)
      .forEach((c) => console.log(`${String(c.rank).padStart(3)}. ${String(Math.round(c.strength)).padStart(5)} ${c.club} (${c.players} ranked)`));
  }
  console.log(`\nStrongest clubs combined (average standard score over all five pools), ${clubs.combined.length} clubs:`);
  clubs.combined
    .slice(0, 10)
    .forEach((c) =>
      console.log(`${String(c.rank).padStart(3)}. ${c.score.toFixed(2).padStart(5)} ${c.club} (${Object.entries(c.pools).map(([pool, p]) => `${pool} ${Math.round(p.strength)}`).join(", ")})`)
    );
}
