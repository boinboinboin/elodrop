// Fits the draws' estimate for newcomers (NEWCOMER in draws/draw-sim.mjs) on newcomers' first tournaments, tests it on
// the latest seasons, and says whether the constants there still fit (pipeline/README.md, "Tournament draws": Ratings).
// Run it at the start of a season, after rate.mjs (it reads data/matches); it changes nothing: a new fit goes into
// draw-sim.mjs by hand.
//
// A newcomer is a player in their first tournament in a discipline. The draws hold them at one estimate all tournament:
// the start rating of their class (as the rating system starts them, foreign players higher), or in doubles, with a
// singles rating, the rating system's doubles start from it. Four groups, each with its own constants: newcomers from
// the start rating in senior and in junior classes, from foreign clubs, and doubles from the singles rating. Their level is taken as that estimate + u, with u normal
// (mean `shift`, standard deviation `spread`), one u per newcomer for the whole tournament. For each of their matches,
// the opponent side's rating before it comes from the match's win chance in the match log; `shift` and `spread` are
// fitted by maximum likelihood over each newcomer's matches together (integrated over u).
//
// Usage: node tools/fit-newcomers.mjs [--from 2022-07-01] [--test-seasons 2]
import { readdirSync, readFileSync } from "node:fs";
import { NEWCOMER } from "../draws/draw-sim.mjs";
import { regionLookup } from "../rating/rate.mjs";
import * as R from "../rating/rules.mjs";
import { PIPELINE as DIR } from "../paths.mjs";

const arg = (name, fallback) => {
  const i = process.argv.indexOf(name);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const FROM = arg("--from", "2022-07-01");
const TEST_SEASONS = +arg("--test-seasons", 2);
const seasonOf = (day) => (+day.slice(5, 7) >= 7 ? +day.slice(0, 4) : +day.slice(0, 4) - 1);
const TEST_FROM = `${seasonOf(new Date().toISOString().slice(0, 10)) - TEST_SEASONS + 1}-07-01`;
const SINGLES = new Set(["men", "women"]);
// A first tournament: the matches of the first one's tournament (the event without its class) within 4 days
const tournamentOf = (event) => (event ?? "").replace(/\s*\([^)]*\)\s*$/, "");
const FIRST_TOURNAMENT_DAYS = 4;

// Each player's club (their newest), for foreign players
const clubs = new Map();
for (const list of Object.values(JSON.parse(readFileSync(`${DIR}data/ratings.json`, "utf8")).pools)) for (const p of list) if (p.club && !clubs.has(p.id)) clubs.set(p.id, p.club);
const regionOf = regionLookup();
const isForeign = (club) => Boolean(club) && !club.includes("/") && regionOf(club) === null;

// ---- The newcomers' matches ----
// Per match: the newcomer (id, pool), their group (NEWCOMER's key), the first day, foreign or not, the result, and
// dDraw: the opponent side's rating minus the newcomer's side's, before the match, with the newcomer at their estimate
// (in doubles, the newcomer moves their side by half: `half`), and the expected score's scale.
const rows = [];
for (const f of readdirSync(`${DIR}data/matches`)) {
  if (!f.endsWith(".json")) continue;
  const id = +f.replace(".json", "");
  const log = JSON.parse(readFileSync(`${DIR}data/matches/${f}`, "utf8"));
  const singlesDays = ["men", "women"].flatMap((p) => (log[p]?.all ?? []).map((m) => m.day)).sort();
  for (const [pool, p] of Object.entries(log)) {
    const all = [...(p.all ?? [])].reverse(); // oldest first
    if (!all.length || all[0].day < FROM) continue;
    const first = all[0];
    const doubles = !SINGLES.has(pool);
    const fromSingles = doubles && singlesDays.length && singlesDays[0] < first.day;
    // As the draws (upcoming.mjs ratingOf): a junior class by the class's level, as the rating system reads it
    const junior = R.tournamentLevel(/\(([^)]*)\)\s*$/.exec(first.event ?? "")?.[1] ?? "").junior;
    const group = fromSingles ? "singles" : isForeign(clubs.get(id)) ? "foreign" : junior ? "junior" : "start";
    // The estimate: the rating before the first match (the rating system's start for them)
    const estimate = first.rating - first.change - (first.pull ?? 0);
    const s = R.scaleOf(pool);
    for (const m of all) {
      if (tournamentOf(m.event) !== tournamentOf(first.event) || Date.parse(m.day) - Date.parse(first.day) > FIRST_TOURNAMENT_DAYS * 864e5) break;
      if ((m.result !== 0 && m.result !== 1) || !(m.winChance > 0 && m.winChance < 1)) continue;
      const before = m.rating - m.change - (m.pull ?? 0);
      const d = s * Math.log10(1 / m.winChance - 1);
      rows.push({ key: `${id}|${pool}`, group, day: first.day, foreign: isForeign(clubs.get(id)), won: m.result === 1, s, half: doubles ? 0.5 : 1, dDraw: d + (before - estimate) * (doubles ? 0.5 : 1) });
    }
  }
}

// ---- The model ----
// A standard normal over a grid, for the integrals over u
const Z = [];
for (let z = -5; z <= 5.0001; z += 0.25) Z.push([z, Math.exp((-z * z) / 2)]);
const W = Z.reduce((s, [, w]) => s + w, 0);
const p = (r, u) => 1 / (1 + 10 ** ((r.dDraw - u * r.half) / r.s));
/** A match's chance for the newcomer, averaged over their level (what the draws show) */
const chance = (r, { shift, spread }) => Z.reduce((s, [z, w]) => s + w * p(r, shift + spread * z), 0) / W;
const byNewcomer = (xs) => [...Map.groupBy(xs, (r) => r.key).values()];
/** Log likelihood per newcomer, their matches together */
function joint(groups, { shift, spread }) {
  let L = 0;
  for (const g of groups) {
    let e = 0;
    for (const [z, w] of Z) {
      let pr = w;
      for (const r of g) pr *= r.won ? p(r, shift + spread * z) : 1 - p(r, shift + spread * z);
      e += pr;
    }
    L += Math.log(Math.max(e / W, 1e-300));
  }
  return L / groups.length;
}
function fit(xs) {
  const groups = byNewcomer(xs);
  let best = null;
  const tryAt = (shift, spread) => {
    const L = joint(groups, { shift, spread });
    if (!best || L > best.L) best = { shift, spread, L };
  };
  for (let shift = -400; shift <= 100; shift += 10) for (let spread = 0; spread <= 500; spread += 20) tryAt(shift, spread);
  const { shift: s0, spread: d0 } = best;
  for (let shift = s0 - 10; shift <= s0 + 10; shift += 2) for (let spread = Math.max(0, d0 - 20); spread <= d0 + 20; spread += 4) tryAt(shift, spread);
  return { shift: best.shift, spread: best.spread };
}
/** The variance of a newcomer's wins in their matches, if the model is right: their matches go together (their level is
 *  one for all of them), so wider than as many separate matches */
function winsVariance(g, { shift, spread }) {
  let mean = 0;
  let square = 0;
  for (const [z, w] of Z) {
    const ps = g.map((r) => p(r, shift + spread * z));
    const m = ps.reduce((a, b) => a + b, 0);
    const v = ps.reduce((a, q) => a + q * (1 - q), 0);
    mean += (w * m) / W;
    square += (w * (v + m * m)) / W;
  }
  return square - mean * mean;
}
const logLoss = (xs, m) => -xs.reduce((s, r) => s + Math.log(Math.min(Math.max(r.won ? chance(r, m) : 1 - chance(r, m), 1e-9), 1)), 0) / xs.length;
const pct = (v) => `${(100 * v).toFixed(1)}%`;
const expected = (xs, m) => xs.reduce((s, r) => s + chance(r, m), 0) / xs.length;
const wonShare = (xs) => xs.filter((r) => r.won).length / xs.length;
function bands(xs, m) {
  const edges = [0, 0.2, 0.35, 0.5, 0.65, 0.8, 1.0001];
  return edges.slice(0, -1).map((a, i) => {
    const b = edges[i + 1];
    const xsIn = xs.filter((r) => { const c = chance(r, m); return c >= a && c < b; });
    return xsIn.length ? `${Math.round(100 * a)}–${Math.min(100, Math.round(100 * b))}%: ${xsIn.length}, predicted ${pct(expected(xsIn, m))}, won ${pct(wonShare(xsIn))}` : null;
  }).filter(Boolean);
}

// ---- Fit and test ----
const NAMES = {
  start: "from the class's start rating (singles, doubles without singles), in a senior class",
  junior: "the same in a junior class",
  foreign: "from a foreign club, from the class's start rating with the foreign bonus",
  singles: "doubles from the singles rating",
};
console.log(`Newcomers' first tournaments from ${FROM}: fitted before ${TEST_FROM}, tested from it`);
let stale = false;
for (const group of ["start", "junior", "foreign", "singles"]) {
  const xs = rows.filter((r) => r.group === group);
  const train = xs.filter((r) => r.day < TEST_FROM);
  const test = xs.filter((r) => r.day >= TEST_FROM);
  const now = NEWCOMER[group] ?? NEWCOMER.start;
  const refit = fit(train);
  console.log(`\n${NAMES[group]}: ${byNewcomer(train).length} newcomers (${train.length} matches) to fit, ${byNewcomer(test).length} (${test.length}) to test`);
  console.log(`  in draw-sim.mjs: ${now.shift} ± ${now.spread}; fitted now: ${refit.shift} ± ${refit.spread}`);
  for (const [name, m] of [["no estimate (start rating)", { shift: 0, spread: 0 }], ["draw-sim.mjs", now], ["fitted now", refit]]) {
    console.log(`  ${name.padEnd(26)} test: log loss ${logLoss(test, m).toFixed(4)} per match, ${joint(byNewcomer(test), m).toFixed(4)} per newcomer · predicted ${pct(expected(test, m))}, won ${pct(wonShare(test))}`);
  }
  console.log(`  draw-sim.mjs by chance, tested:\n${bands(test, now).map((b) => `    ${b}`).join("\n")}`);
  // Stale: the fit now predicts the test seasons clearly better (0.005 per newcomer), or the constants are off by more
  // than chance (two standard errors of the share won, if the chances were right, a newcomer's matches together)
  const se = Math.sqrt(byNewcomer(test).reduce((v, g) => v + winsVariance(g, now), 0)) / test.length;
  const gap = expected(test, now) - wonShare(test);
  const better = joint(byNewcomer(test), refit) - joint(byNewcomer(test), now);
  console.log(`  draw-sim.mjs is ${(100 * Math.abs(gap)).toFixed(2)} points ${gap > 0 ? "above" : "below"} the share won (chance allows ${(200 * se).toFixed(2)}); the new fit ${better > 0 ? "better" : "worse"} by ${Math.abs(better).toFixed(4)} per newcomer`);
  // The verdict: a new fit clearly better (update), or off by more than chance though a new fit isn't better (the latest
  // seasons' newcomers differ from the earlier ones: watch it, or fit on recent seasons with --from)
  const verdict = better > 0.005 ? `use the new fit, ${refit.shift} ± ${refit.spread}` : Math.abs(gap) > 2 * se ? "off by more than chance, but a new fit is no better: the latest seasons' newcomers differ; watch it" : "fits";
  console.log(`  → ${verdict}`);
  if (better > 0.005) stale = true;
}
console.log(`\n${stale ? "Some constants in draw-sim.mjs should change (above): test the new values on the draws first." : "The constants in draw-sim.mjs still fit (any group off by more than chance is marked above)."}`);
