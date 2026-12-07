// Compare our Elo ratings with the official NBF ranking lists (fetch-ranking.mjs, then rate.mjs).
// Usage: node tools/compare-ranking.mjs
// Run by the pipeline once a week (Monday's run, and whenever its file is missing), for the "Does it work?" part of
// the site's How it works: the totals go to data/ranking/comparison.json (kept between runs with the lists; exported
// as ranking-comparison.json): the day the first list ends (the games are after it), the games, each favourite's
// share won (percentages to a tenth), the games they disagree on and Elo's share of those, and the established
// players' games. No timestamp in it, so it's only uploaded (and the page refreshed) when a number changes.
//
// For each season's final official list, both systems pick a favourite for every game in the
// 12 months after the list date between two players on that list: the one with more official
// points, and the one with the higher Elo rating at the same date (from data/ratings-weekly.json).
// Also prints the Spearman rank correlation between official points and Elo, and both systems'
// results on the games between established players: ESTABLISHED_GAMES or more rated games each in
// the discipline before the list date, so their ratings had time to settle.
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { collectGames } from "../rating/rate.mjs";
import { PIPELINE } from "../paths.mjs";

const DIR = `${PIPELINE}data/`;
const DAY_MS = 86_400_000;
const ESTABLISHED_GAMES = 20;
const weekly = JSON.parse(readFileSync(`${DIR}ratings-weekly.json`, "utf8")).pools;
const games = collectGames();

// Rating at the end of the last full week before `day`, or null if the player hadn't started yet.
function eloAt(pool, id, day) {
  const h = weekly[pool][id];
  if (!h) return null;
  const i = Math.floor((Date.parse(day) - Date.parse(h.from)) / (7 * DAY_MS)) - 1;
  return i < 0 ? null : h.ratings[Math.min(i, h.ratings.length - 1)];
}

const ranks = (values) => {
  const r = [];
  values.map((v, i) => [v, i]).sort((a, b) => a[0] - b[0]).forEach(([, i], k) => (r[i] = k));
  return r;
};
function spearman(xs, ys) {
  const [a, b, mean] = [ranks(xs), ranks(ys), (xs.length - 1) / 2];
  let cov = 0, va = 0, vb = 0;
  for (let i = 0; i < xs.length; i++) {
    cov += (a[i] - mean) * (b[i] - mean);
    va += (a[i] - mean) ** 2;
    vb += (b[i] - mean) ** 2;
  }
  return cov / Math.sqrt(va * vb);
}

const percent = (a, b) => (b ? `${((100 * a) / b).toFixed(1)}%` : "-").padStart(6);
const total = { n: 0, official: 0, elo: 0, disagree: 0, eloRight: 0 };
let from = null; // The first list's end date
const established = { n: 0, official: 0, elo: 0 };
console.log("season   pool   games  official  elo     | disagree: elo right | spearman (players)");
// Each season's final list (<season id>.json); the seeding lists and earlier versions are in subfolders
for (const file of readdirSync(`${DIR}ranking`).filter((f) => /^\d+\.json$/.test(f)).sort()) {
  const list = JSON.parse(readFileSync(`${DIR}ranking/${file}`, "utf8"));
  const end = list.period.split(" til ")[1].split(".").reverse().join("-"); // "30.06.2026" -> "2026-06-30"
  const until = new Date(Date.parse(end) + 365 * DAY_MS).toISOString().slice(0, 10);
  if (!from || end < from) from = end;
  for (const pool of ["men", "women"]) {
    const points = new Map(list[pool].map((p) => [p.id, p.points]));
    const elo = new Map(list[pool].map((p) => [p.id, eloAt(pool, p.id, end)]));
    const both = list[pool].filter((p) => elo.get(p.id) != null);
    const rho = spearman(both.map((p) => p.points), both.map((p) => elo.get(p.id)));
    const played = new Map();
    for (const g of games) {
      if (g.pool !== pool || g.day > end) continue;
      for (const id of [g.side1[0].id, g.side2[0].id]) played.set(id, (played.get(id) ?? 0) + 1);
    }

    const s = { n: 0, official: 0, elo: 0, disagree: 0, eloRight: 0 };
    for (const g of games) {
      if (g.pool !== pool || g.day <= end || g.day > until || g.s === 0.5) continue;
      const [pa, pb, ea, eb] = [points.get(g.side1[0].id), points.get(g.side2[0].id), elo.get(g.side1[0].id), elo.get(g.side2[0].id)];
      if (pa == null || pb == null || ea == null || eb == null || pa === pb || ea === eb) continue;
      const officialRight = pa > pb === (g.s === 1);
      const eloRight = ea > eb === (g.s === 1);
      s.n++;
      s.official += officialRight;
      s.elo += eloRight;
      if ((played.get(g.side1[0].id) ?? 0) >= ESTABLISHED_GAMES && (played.get(g.side2[0].id) ?? 0) >= ESTABLISHED_GAMES) {
        established.n++;
        established.official += officialRight;
        established.elo += eloRight;
      }
      if (officialRight !== eloRight) {
        s.disagree++;
        s.eloRight += eloRight;
      }
    }
    for (const k in total) total[k] += s[k];
    console.log(
      `${list.season}  ${pool.padEnd(6)} ${String(s.n).padStart(5)}   ${percent(s.official, s.n)}  ${percent(s.elo, s.n)}  | ` +
        `${String(s.disagree).padStart(4)}: ${percent(s.eloRight, s.disagree)}   | ${rho.toFixed(3)} (${both.length})`
    );
  }
}
console.log(
  `Total ${total.n} games: official favourite won ${percent(total.official, total.n).trim()}, ` +
    `Elo favourite ${percent(total.elo, total.n).trim()}. ` +
    `They disagree on ${total.disagree} games; Elo was right in ${percent(total.eloRight, total.disagree).trim()} of them.`
);
console.log(
  `Between established players (${ESTABLISHED_GAMES}+ rated games each before the list date): ${established.n} games, ` +
    `official favourite won ${percent(established.official, established.n).trim()}, Elo favourite ${percent(established.elo, established.n).trim()}.`
);

// For the site (see the top)
const share = (a, b) => (b ? Math.round((1000 * a) / b) / 10 : null);
writeFileSync(
  `${DIR}ranking/comparison.json`,
  JSON.stringify(
    {
      from,
      games: total.n,
      elo: share(total.elo, total.n),
      official: share(total.official, total.n),
      disagree: { games: total.disagree, elo: share(total.eloRight, total.disagree) },
      established: { minGames: ESTABLISHED_GAMES, games: established.n, elo: share(established.elo, established.n), official: share(established.official, established.n) },
    },
    null,
    1,
  ),
);
