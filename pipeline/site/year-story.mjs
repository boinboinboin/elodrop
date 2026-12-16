// The year in review (web/app/[lang]/(site)/year): the public story's numbers for a calendar year, and the
// tournaments the story still waits for (the front page's countdown lists them). Run by the nightly workflow in its
// window: through December for the year ending, and through January for the year before (late results and
// corrections); outside it nothing changes, and the files made stay as they are (kept in the raw bucket, so a
// published story stays). export.mjs copies them to the web data.
// Usage: node site/year-story.mjs [--year 2026] [--force]   (after rate.mjs and upcoming.mjs)
//   --year: that year, in or out of its window; --force: outside the window too
//
// data/year-story/<year>.json          the story (web/components/year-in-review/types.ts YearStory); its `everyone`
//                                      (every player's counts, for the personal story's ranks) is never served in
//                                      the public story (web/app/api/year leaves it out)
// data/year-story/<year>-waiting.json  the year's tournaments not over or without results on the site yet, by their
//                                      last day: { tournaments: [{ name, startDate, endDate }] }. No time in it:
//                                      the front page reads it, and is refreshed only when the list changes
//
// Every named player is U13 or older (birth year known; an unknown one counts as an adult): juniors' names are kept
// to U13 and up. A match, rivalry, pair or draw with a younger player in it is left out.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { combinedRanking, collectGames, computeRatings, regionLookup } from "../rating/rate.mjs";
import * as R from "../rating/rules.mjs";
import { osloToday } from "./elostonk.mjs";
import { PIPELINE as DIR } from "../paths.mjs";

const DATA = `${DIR}data`;
const OUT = `${DATA}/year-story`;
const args = process.argv.slice(2);
const option = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : null);
const today = osloToday();

// The year: the one ending in December, the one before in January; none otherwise (unless --year or --force)
const month = +today.slice(5, 7);
const Y = option("--year") ?? (month === 12 ? today.slice(0, 4) : month === 1 || args.includes("--force") ? String(+today.slice(0, 4) - (month === 1 ? 1 : 0)) : null);
if (!Y) {
  console.log("Not in a year in review's window (December, January): nothing to do");
  process.exit(0);
}

const J = (f) => JSON.parse(readFileSync(`${DATA}/${f}`, "utf8"));
const SINGLES = ["men", "women"];
const DOUBLES = ["mensDoubles", "womensDoubles", "mixedDoubles"];
const POOLS = [...SINGLES, ...DOUBLES];
const birth = J("birth-years.json");
const players = new Map(J("players.json").map((p) => [p.id, p]));
const clubs = J("clubs.json");
const regionOfClub = new Map(clubs.map((c) => [c.name, c.region]));
const age = (id, year = Y) => (birth[id] ? +year - birth[id] : null);
// U13 and up: 11 or older that year (U11 and U9 left out); unknown birth year counts as adult. publicOk and isJunior
// are this year's (one argument, so they can be given to filter and every); *In for another year
const publicOkIn = (id, year) => age(id, year) === null || age(id, year) >= 11;
const isJuniorIn = (id, year) => age(id, year) !== null && age(id, year) < 19;
const publicOk = (id) => publicOkIn(id, Y);
const isJunior = (id) => isJuniorIn(id, Y);
// The register has a few names with an escaped apostrophe ("Dell\\u0027Acqua"): decoded
const name = (id) => (players.get(+id)?.name ?? `#${id}`).replace(/\\u([0-9a-f]{4})/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
const top = (arr, n, key, desc = true) => [...arr].sort((a, b) => (desc ? key(b) - key(a) : key(a) - key(b))).slice(0, n);
const avg = (a) => a.reduce((x, y) => x + y, 0) / a.length;
const P = (id) => ({ id: +id, name: name(id), club: players.get(+id)?.club ?? null, ...(isJunior(id) ? { age: age(id) } : {}) });
/** The last day the story counts: today, or the year's last day once it's over */
const lastDay = today < `${Y}-12-31` ? today : `${Y}-12-31`;

// ---------------------------------------------------------------- every player's matches
const LAST = String(+Y - 1);
const unique = new Map(); // pool|key -> match (from the first player's side seen)
const uniqueLast = new Map(); // the same, the year before (to compare with)
const per = new Map(); // id -> { pools: { pool: [match, oldest first] }, last: { pool: matches the year before } }
const perLast = new Map(); // id -> { pool: [match the year before, oldest first] }
const firstEver = new Map();
const years = new Map(); // id -> the years they played a match in
const lastCount = new Map(); // id -> their matches the year before
const playedDays = new Map(POOLS.map((p) => [p, new Map()]));
for (const f of readdirSync(`${DATA}/matches`)) {
  const id = +f.replace(".json", "");
  const m = J(`matches/${f}`);
  const me = { pools: {}, last: {} };
  for (const pool of POOLS) {
    const all = m[pool]?.all ?? [];
    for (const x of all) {
      if (!firstEver.has(id) || x.day < firstEver.get(id)) firstEver.set(id, x.day);
      (years.get(id) ?? years.set(id, new Set()).get(id)).add(x.day.slice(0, 4));
    }
    const days = all.map((x) => x.day).filter((d) => d >= `${+Y - 1}-01-01` && d <= `${Y}-12-31`);
    if (days.length) playedDays.get(pool).set(id, days.sort());
    const yr = all.filter((x) => x.day.startsWith(Y));
    const ly = all.filter((x) => x.day.startsWith(LAST));
    me.last[pool] = ly.length;
    if (ly.length) (perLast.get(id) ?? perLast.set(id, {}).get(id))[pool] = ly.slice().reverse();
    for (const x of ly) if (!uniqueLast.has(`${pool}|${x.key}`)) uniqueLast.set(`${pool}|${x.key}`, { ...x, pool, me: id });
    if (!yr.length) continue;
    // The files list the newest first
    me.pools[pool] = yr.slice().reverse();
    for (const x of yr) {
      const k = `${pool}|${x.key}`;
      if (!unique.has(k)) unique.set(k, { ...x, pool, me: id });
    }
  }
  if (Object.keys(me.pools).length) per.set(id, me);
  if (Object.values(me.last).some(Boolean)) lastCount.set(id, Object.values(me.last).reduce((a, b) => a + b, 0));
}
const matches = [...unique.values()];
const tId = (m) => (m.key[0] === "T" ? m.key.split(" ")[0].replace(/\..*/, "") : null);
// A tournament's name as it's known: the organiser first unless the name already starts with it ("Alta Alta Open
// 2026": "Alta Open 2026"), and without the federation's "NBF"
const cleanName = (n) => n.replace(/^(\S+) (?=\1( |$))/, "").replace(/^NBF /, "");
const tNames = new Map();
const tName = (id) => {
  if (!tNames.has(id)) {
    try {
      tNames.set(id, cleanName(J(`portalen/${id.slice(1)}.json`).name));
    } catch {
      tNames.set(id, null);
    }
  }
  return tNames.get(id);
};
const eventName = (m) => (tId(m) && tName(tId(m))) || cleanName(m.event.replace(/ \([^)]*\)$/, ""));
const niceEvent = (m) => (tId(m) && tName(tId(m)) ? `${tName(tId(m))} (${m.event.match(/\(([^)]*)\)$/)?.[1] ?? ""})` : m.event);
const cls = (m) => m.event.match(/\(([^)]*)\)$/)?.[1] ?? "";
const parseScore = (s) => (s ? s.split(", ").map((x) => x.split("-").map(Number)).filter((x) => x.length === 2 && x.every(Number.isFinite) && Math.max(...x) <= 30) : []);
const matchPoints = (m) => parseScore(m.score).flat().reduce((a, b) => a + b, 0);

// ---------------------------------------------------------------- the year in numbers
const tMatches = matches.filter(tId);
const tournaments = new Map();
for (const m of tMatches) {
  const t = tournaments.get(tId(m)) ?? { id: tId(m), name: eventName(m), matches: [], players: new Set() };
  t.matches.push(m);
  tournaments.set(tId(m), t);
}
for (const [id, p] of per) for (const pool in p.pools) for (const x of p.pools[pool]) if (tId(x)) tournaments.get(tId(x)).players.add(id);
/** A year's matches in numbers (`pointsPerMatch`: of the matches with a score) */
const matchStats = (list) => {
  let sets = 0, points = 0, threeSet = 0, scored = 0;
  for (const m of list) {
    const s = parseScore(m.score);
    if (!s.length) continue;
    scored++;
    sets += s.length;
    points += s.reduce((a, [x, y]) => a + x + y, 0);
    if (s.length === 3) threeSet++;
  }
  const t = list.filter(tId);
  return { matches: list.length, tournamentMatches: t.length, teamMatches: list.filter((m) => m.key[0] === "L").length, tournaments: new Set(t.map(tId)).size, sets, points, threeSetShare: +(threeSet / scored).toFixed(3), pointsPerMatch: +(points / scored).toFixed(1) };
};
/** Matches per player: the mean, the median and the percentiles (the 0th to the 100th) */
const countStats = (values) => {
  const counts = [...values].sort((a, b) => a - b);
  return { medianMatches: counts[Math.floor(counts.length / 2)], meanMatches: +avg(counts).toFixed(1), matchCounts: Array.from({ length: 101 }, (_, i) => counts[Math.min(counts.length - 1, Math.floor((i / 100) * counts.length))]) };
};
const FOREIGN_CLUB = (id) => /\(/.test(players.get(+id)?.club ?? "");
/** Gone: played the year before, not this one (playing for a Norwegian club) */
const goneIn = (year) => [...years].filter(([id, ys]) => ys.has(String(+year - 1)) && !ys.has(String(year)) && players.get(id)?.club && !FOREIGN_CLUB(id)).length;
const newcomers = [...per.keys()].filter((id) => firstEver.get(id)?.startsWith(Y));
const story = { year: +Y, generatedAt: new Date().toISOString() };
story.totals = { ...matchStats(matches), players: per.size, newcomers: newcomers.length };
// The year before, to compare with: its totals and its players' matches
story.lastYear = { year: +LAST, ...matchStats([...uniqueLast.values()]), players: lastCount.size, newcomers: [...lastCount.keys()].filter((id) => firstEver.get(id)?.startsWith(LAST)).length, gone: goneIn(LAST), ...countStats(lastCount.values()) };

// The longest matches: sets went from 21 to 15 points with the 2026/2027 season (from July 1st), so each part apart;
// every player in them U13+
{
  const SWITCH = `${Y}-07-01`;
  const longestOf = (list) =>
    top(list, 40, matchPoints)
      .filter((m) => [m.me, m.partner?.id, ...m.opponents.map((o) => o.id)].filter(Boolean).every(publicOk))
      .slice(0, 5)
      .map((m) => ({ score: m.score, points: matchPoints(m), event: niceEvent(m), pool: m.pool, day: m.day, won: m.result === 1, side: [m.me, ...(m.partner ? [m.partner.id] : [])].map(P), opponents: m.opponents.map((o) => P(o.id)) }));
  const scoredMatches = matches.filter((m) => parseScore(m.score).length);
  story.longestMatches = longestOf(scoredMatches.filter((m) => m.day < SWITCH));
  story.longestMatches15 = longestOf(scoredMatches.filter((m) => m.day >= SWITCH));
}
// The busiest week (from its Monday), and what was played in it
{
  const byWeek = new Map();
  for (const m of matches) {
    const d = new Date(m.day);
    const monday = new Date(d - ((d.getUTCDay() + 6) % 7) * 864e5).toISOString().slice(0, 10);
    byWeek.set(monday, (byWeek.get(monday) ?? 0) + 1);
  }
  const [w, n] = top([...byWeek], 1, (x) => x[1])[0];
  const until = new Date(Date.parse(w) + 7 * 864e5).toISOString().slice(0, 10);
  const inWeek = new Map();
  for (const m of matches.filter((m) => m.day >= w && m.day < until)) {
    const k = tId(m) ?? `L|${eventName(m)}`;
    const x = inWeek.get(k) ?? { name: tId(m) ? eventName(m) : eventName(m).replace(/\s*\(.*$/, ""), kind: tId(m) ? "tournament" : "league", matches: 0 };
    x.matches++;
    inWeek.set(k, x);
  }
  story.busiestWeek = { from: w, matches: n, events: [...inWeek.values()].sort((a, b) => b.matches - a.matches) };
}

// ---------------------------------------------------------------- weekly ratings, activity, gains
const GENDER = { men: "M", mensDoubles: "M", women: "K", womensDoubles: "K" };
// A player in a discipline of their gender (the register's), as the rankings list them
const poolOk = (pool, id) => !GENDER[pool] || !players.get(+id)?.gender || players.get(+id).gender === GENDER[pool];
const hist = J("ratings-weekly.json").pools;
const weekIndex = (from, day) => Math.floor((Date.parse(day) - Date.parse(from)) / (7 * 864e5));
const ratingAt = (pool, id, day) => {
  const h = hist[pool][id];
  if (!h) return null;
  const i = weekIndex(h.from, day);
  return i < 0 ? null : h.ratings[Math.min(i, h.ratings.length - 1)];
};
// The year's start: the last week of the year before
const startDay = `${+Y - 1}-12-28`;
// Active: a match in the 12 months before the day, as the rankings count it
const activeAt = (pool, id, day) => {
  const yearAgo = new Date(Date.parse(day) - 365 * 864e5).toISOString().slice(0, 10);
  return (playedDays.get(pool).get(id) ?? []).some((d) => d >= yearAgo && d < day);
};
// Improvement: 10+ matches this year and 5+ last year in the discipline, rated since before the year
const gains = {};
for (const pool of POOLS) {
  gains[pool] = [];
  for (const [id, h] of Object.entries(hist[pool])) {
    const p = per.get(+id);
    const n = p?.pools[pool]?.length ?? 0;
    if (!poolOk(pool, id) || n < 10 || h.from > startDay || (p.last[pool] ?? 0) < 5) continue;
    const before = ratingAt(pool, id, startDay), now = ratingAt(pool, id, lastDay);
    gains[pool].push({ id: +id, before, now, gain: now - before, n });
  }
}
story.totals.gone = goneIn(Y);

// The most improved, seniors and juniors U13+, each discipline's top 5 (the best with their weekly line)
const weekly = (pool, id) => {
  const h = hist[pool][id];
  return h.ratings.slice(Math.max(0, weekIndex(h.from, startDay)), weekIndex(h.from, lastDay) + 1);
};
story.improved = POOLS.map((pool) => ({
  pool,
  ...Object.fromEntries(
    [
      ["seniors", gains[pool].filter((g) => !isJunior(g.id))],
      ["juniors", gains[pool].filter((g) => isJunior(g.id) && publicOk(g.id))],
    ].map(([k, list]) => [k, top(list, 5, (g) => g.gain).map((g, i) => ({ player: P(g.id), before: g.before, after: g.now, ...(i === 0 ? { weeks: weekly(pool, g.id) } : {}) }))]),
  ),
}));
const allGain = POOLS.flatMap((p) => gains[p]).map((g) => g.gain).sort((a, b) => a - b);
story.medianGain = allGain[Math.floor(allGain.length / 2)];

// Every player's counts in a year (their matches in every discipline): the busiest and the leaders of each (U13+),
// seniors and juniors, this year and the year before's leaders; and everyone's (any age), for the personal story's
// ranks among all the year's players (`everyone`, never served to the public story: web/app/api/year)
const METRICS = ["matches", "wins", "sets", "setsWon", "pointsWon", "tournaments", "days", "opponents", "threeSetters", "comebacks", "points"];
/** A player's counts from their matches (the scores from their side) */
const counts = (all) => {
  const c = Object.fromEntries(METRICS.map((k) => [k, 0]));
  c.matches = all.length;
  for (const m of all) {
    const s = parseScore(m.score);
    const won = m.result === 1;
    if (won) c.wins++;
    c.sets += s.length;
    for (const [a, b] of s) {
      if (a > b) c.setsWon++;
      c.points += a + b;
      c.pointsWon += a;
    }
    if (s.length === 3) c.threeSetters++;
    if (won && s.length > 1 && s[0][0] < s[0][1]) c.comebacks++;
  }
  c.tournaments = new Set(all.map(tId).filter(Boolean)).size;
  c.days = new Set(all.map((m) => m.day)).size;
  c.opponents = new Set(all.flatMap((m) => m.opponents.map((o) => o.id))).size;
  return c;
};
const countsNow = new Map([...per].map(([id, p]) => [id, counts(Object.values(p.pools).flat())]));
const countsLast = new Map([...perLast].map(([id, pools]) => [id, counts(Object.values(pools).flat())]));
const PUBLIC_METRICS = METRICS.filter((k) => k !== "points");
const groups = (all, year) => {
  const list = [...all].filter(([id]) => publicOkIn(id, year)).map(([id, c]) => ({ id, ...c }));
  return [
    ["seniors", list.filter((b) => !isJuniorIn(b.id, year))],
    ["juniors", list.filter((b) => isJuniorIn(b.id, year))],
  ];
};
story.busiest = Object.fromEntries(groups(countsNow, Y).map(([k, list]) => [k, Object.fromEntries(PUBLIC_METRICS.map((s) => [s, top(list, 5, (b) => b[s]).map((b) => ({ player: P(b.id), value: b[s] }))]))]));
// The year before's leader of each, as they were then (their age that year)
story.busiestLast = Object.fromEntries(
  groups(countsLast, LAST).map(([k, list]) => [
    k,
    Object.fromEntries(
      PUBLIC_METRICS.map((s) => {
        const b = top(list, 1, (x) => x[s])[0];
        return [s, b ? { player: { ...P(b.id), ...(isJuniorIn(b.id, LAST) ? { age: age(b.id, LAST) } : {}) }, value: b[s] } : null];
      }),
    ),
  ]),
);
{
  const gender = (id) => players.get(+id)?.gender ?? null;
  const rows = (all) => Object.fromEntries([...all].map(([id, c]) => [id, [gender(id), ...METRICS.map((k) => c[k])]]));
  story.everyone = { metrics: METRICS, now: rows(countsNow), last: rows(countsLast) };
}
{
  // Every player's matches this year, for the medians and the personal story's "more than X % of the players"
  // (percentiles, 0th to 100th)
  Object.assign(story, countStats([...per.values()].map((p) => Object.values(p.pools).flat().length)));
}

// The newcomers: their first match in Norway this year, for a Norwegian club, U13+, 5+ matches in the discipline
for (const pool of POOLS) {
  const list = newcomers
    .filter(publicOk)
    .filter((id) => poolOk(pool, id) && !FOREIGN_CLUB(id) && hist[pool][id] && (per.get(id).pools[pool]?.length ?? 0) >= 5)
    .map((id) => ({ id, now: ratingAt(pool, id, lastDay) }));
  (story.newcomers ??= []).push({ pool, list: top(list, 10, (x) => x.now).map((x) => ({ player: P(x.id), rating: x.now })) });
}

// Number one: each week's best rated active player (any age). Mixed doubles has a list for men and one for women,
// as on the site (its ratings don't compare a man with a woman)
for (const [pool, gender] of [...POOLS.filter((p) => p !== "mixedDoubles").map((p) => [p, null]), ["mixedDoubles", "M"], ["mixedDoubles", "K"]]) {
  const reigns = [];
  let cur = null, lastTwo = null;
  for (let w = Date.parse(`${Y}-01-05`); w <= Date.parse(lastDay); w += 7 * 864e5) {
    const day = new Date(w).toISOString().slice(0, 10);
    const ranked = [...playedDays.get(pool).keys()]
      .filter((id) => poolOk(pool, id) && (!gender || players.get(+id)?.gender === gender) && activeAt(pool, id, day))
      .map((id) => ({ id, r: ratingAt(pool, id, day) }))
      .filter((x) => x.r != null)
      .sort((a, b) => b.r - a.r);
    const best = ranked[0];
    lastTwo = ranked.slice(0, 2);
    if (!cur || cur.id !== best.id) {
      cur = { id: best.id, weeks: 0 };
      reigns.push(cur);
    }
    cur.weeks++;
  }
  (story.numberOne ??= []).push({ pool, ...(gender ? { gender: gender === "M" ? "men" : "women" } : {}), reigns: reigns.map((r) => ({ player: P(r.id), weeks: r.weeks })), lead: lastTwo[0].r - lastTwo[1].r, runnerUp: P(lastTwo[1].id) });
}

// The longest winning streaks this year, per discipline (U13+), and who ended each (named when U13+)
{
  const streaks = [];
  for (const [id, p] of per) {
    if (!publicOk(id)) continue;
    for (const pool in p.pools) {
      if (!poolOk(pool, id)) continue;
      let run = 0, best = 0, end = -1;
      p.pools[pool].forEach((m, i) => {
        run = m.result === 1 ? run + 1 : 0;
        if (run > best) [best, end] = [run, i];
      });
      // Still going: the year's last match in the discipline ended the best run unbeaten
      streaks.push({ id, pool, best, active: best > 0 && run === best, breaker: p.pools[pool][end + 1] });
    }
  }
  const ender = (m) => m && { by: m.opponents.every((o) => publicOk(o.id)) ? m.opponents.map((o) => P(o.id)) : null, day: m.day, score: m.score, event: niceEvent(m) };
  story.streaks = top(streaks, 10, (s) => s.best).map((s) => ({ player: P(s.id), pool: s.pool, wins: s.best, ...(s.active ? { active: true } : { endedBy: ender(s.breaker) }) }));
}

// The biggest upsets: the site's weekly upsets (settled players only), both sides U13+
{
  const ups = J("upsets.json").weeks.flatMap((w) => w.matches).filter((m) => m.day.startsWith(Y)).filter((m) => [...m.winners, ...m.losers].every((p) => publicOk(p.id)));
  const upOut = (u) => ({ chance: u.winChance, pool: u.pool, winners: u.winners.map((p) => ({ ...P(p.id), rating: p.rating })), losers: u.losers.map((p) => ({ ...P(p.id), rating: p.rating })), score: u.score, event: niceEvent(u), day: u.day });
  story.upsets = top(ups, 10, (u) => u.winChance, false).map(upOut);
  story.seniorUpsets = top(ups.filter((u) => u.winners.every((p) => !isJunior(p.id))), 5, (u) => u.winChance, false).map(upOut);
}

// ---------------------------------------------------------------- the draws: luck, favourites, hardest to win
// Each player's rating at their first match in each tournament and discipline: settled by the weekly upsets' rule
// (10+ matches, RD at most 125 in singles, 90 half-size units in doubles), so only events where everyone was count
// for "hardest to win" and "won against the draw" (the predictions hold for them)
const settled = {}; // "T<portalen id>|pool" -> { id: settled }
{
  const DOUBLE = new Set(DOUBLES);
  const MAX = (pool) => (DOUBLE.has(pool) ? 90 * R.DOUBLES_UNIT : 125);
  computeRatings(collectGames(), R.INACTIVITY, {
    weekly: false,
    onGame(g, s1, s2) {
      if (!g.day.startsWith(Y) || !g.source.startsWith("T")) return;
      const t = (settled[`${g.source.split(".")[0]}|${g.pool}`] ??= {});
      for (const p of [...s1, ...s2]) {
        if (p.id in t) continue;
        const rd = R.rdAfterTime(p.rd, (Date.parse(g.day) - Date.parse(p.rdDay)) / 864e5, DOUBLE.has(g.pool) ? R.DOUBLES_RD_MAX : R.RD_MAX);
        t[p.id] = p.matches >= 10 && rd <= MAX(g.pool);
      }
    },
  });
}
const index = J("upcoming.json").tournaments ?? [];
const analyses = index
  .filter((t) => t.startDate?.startsWith(Y) && existsSync(`${DATA}/upcoming/${t.cup2000Id}.json`))
  .map((t) => J(`upcoming/${t.cup2000Id}.json`))
  .map((t) => ({ ...t, name: (t.portalenId && tName(`T${t.portalenId}`)) || cleanName(t.name) }));
{
  const ev = { winners: 0, favouritesWon: 0, favouritesExpected: 0 };
  const entries = [], winners = [];
  for (const t of analyses) {
    if (t.evaluation) for (const k in ev) ev[k] += t.evaluation[k] ?? 0;
    for (const e of t.events) {
      const s = settled[`T${t.portalenId}|${e.pool}`] ?? {};
      const allSettled = e.entries.filter((x) => !x.withdrew).every((x) => x.players.every((p) => s[p.id]));
      for (const x of e.entries) {
        if (x.luck) entries.push({ t: t.name, ev: e.title ?? e.className, x, allSettled });
        if (x.result?.win === 1) winners.push({ t: t.name, className: e.className, pool: e.pool, chance: x.actual.win, x, n: e.entries.length, settled: allSettled });
      }
    }
  }
  const ok = (x) => x.players.every((p) => publicOk(p.id));
  const luckSum = new Map();
  for (const e of entries)
    for (const p of e.x.players) {
      const s = luckSum.get(p.id) ?? { id: p.id, sum: 0, n: 0 };
      s.sum += e.x.luck.score;
      s.n++;
      luckSum.set(p.id, s);
    }
  const ls = [...luckSum.values()].filter((s) => s.n >= 4 && publicOk(s.id));
  const drawOut = (e) => ({ players: e.x.players.map((p) => P(p.id)), luck: +e.x.luck.score.toFixed(2), tournament: e.t, event: e.ev });
  const yearOut = (s) => ({ player: P(s.id), luck: +s.sum.toFixed(2), draws: s.n });
  story.favourites = { won: ev.favouritesWon, events: ev.winners, expected: +ev.favouritesExpected.toFixed(1) };
  story.luck = {
    luckiest: top(entries.filter((e) => ok(e.x)), 5, (e) => e.x.luck.score).map(drawOut),
    unluckiest: top(entries.filter((e) => ok(e.x)), 5, (e) => e.x.luck.score, false).map(drawOut),
    luckiestYear: top(ls, 5, (s) => s.sum).map(yearOut),
    unluckiestYear: top(ls, 5, (s) => s.sum, false).map(yearOut),
    // The unluckiest draws (a round or more lost to them) that still won the event
    beat: top(entries.filter((e) => ok(e.x) && e.allSettled && e.x.result?.win === 1 && e.x.luck.score <= -0.5), 5, (e) => e.x.luck.score, false).map(drawOut),
  };
  // Hardest to win: the winner's chance before the tournament, in events of 4+ entries where every entry was settled
  story.hardest = top(winners.filter((w) => w.n >= 4 && ok(w.x) && w.settled), 10, (w) => w.chance, false).map((w) => ({ chance: w.chance, players: w.x.players.map((p) => ({ ...P(p.id), rating: p.rating })), tournament: w.t, className: w.className, pool: w.pool, entries: w.n }));
}

// ---------------------------------------------------------------- tournaments
{
  const tStats = [...tournaments.values()].map((t) => {
    const sc = t.matches.filter((m) => parseScore(m.score).length);
    const up = sc.filter((m) => (m.result === 1 ? m.winChance : 1 - m.winChance) < 0.25);
    return { ...t, upsets: up.length, upShare: up.length / sc.length, three: sc.filter((m) => parseScore(m.score).length === 3).length / sc.length, sc: sc.length };
  });
  // The upsets and three-setters only of tournaments with 60+ scored matches
  const serious = tStats.filter((t) => t.sc >= 60);
  story.tournaments = {
    biggest: top(tStats, 5, (t) => t.players.size).map((t) => ({ name: t.name, players: t.players.size, matches: t.matches.length })),
    upsets: top(serious, 5, (t) => t.upShare).map((t) => ({ name: t.name, upsets: t.upsets, share: +t.upShare.toFixed(3) })),
    threeSetters: top(serious, 5, (t) => t.three).map((t) => ({ name: t.name, share: +t.three.toFixed(3) })),
  };
}

// The strongest fields: each event (tournament, class and discipline) of 8+ entries by its top 8's average rating (a
// pair's rating: the two's average), in groups: each senior class (E elite, X grand prix, A–D), U19, and the local
// tournaments (neither a championship, NM or UBM (the U15 and U17 championship), nor a ranking tournament)
{
  const fields = [];
  for (const t of tournaments.values()) {
    const byEvent = new Map();
    for (const m of t.matches) {
      const k = `${cls(m)}|${m.pool}`;
      const r = byEvent.get(k) ?? byEvent.set(k, new Map()).get(k);
      const sides = m.partner ? [[[m.me, m.rating], [m.partner.id, m.partner.rating]], m.opponents.map((o) => [o.id, o.rating])] : [[[m.me, m.rating]], m.opponents.map((o) => [o.id, o.rating])];
      for (const side of sides) {
        const key = side.map(([id]) => id).sort().join("+");
        if (!r.has(key) && side.every(([, x]) => Number.isFinite(x))) r.set(key, avg(side.map(([, x]) => x)));
      }
    }
    for (const [k, r] of byEvent) {
      const [className, pool] = k.split("|");
      const best = [...r.values()].sort((a, b) => b - a).slice(0, 8);
      if (best.length < 8) continue;
      const kind = /\bNM\b|\bUBM\b/.test(t.name) ? "nm" : /Ranking|\bRT\b/i.test(t.name) ? "ranking" : "local";
      fields.push({ tournament: t.name, className, pool, rating: Math.round(avg(best)), entries: r.size, kind });
    }
  }
  const GROUPS = [
    ["E", (f) => f.className === "SEN E"],
    ["X", (f) => f.className === "SEN X"],
    ...["A", "B", "C", "D"].map((c) => [c, (f) => f.className === `SEN ${c}`]),
    ["U19", (f) => /^U19/.test(f.className)],
    ["local", (f) => f.kind === "local"],
  ];
  story.fields = GROUPS.map(([key, test]) => ({ key, ...Object.fromEntries(POOLS.map((pool) => [pool, top(fields.filter((f) => f.pool === pool && test(f)), 4, (f) => f.rating).map(({ tournament, className, rating, entries }) => ({ tournament, className, rating, entries }))])) })).filter((g) => POOLS.some((pool) => g[pool].length));
}

// ---------------------------------------------------------------- pairs and rivalries (U13+)
for (const pool of DOUBLES) {
  const pairs = new Map();
  for (const m of matches.filter((m) => m.pool === pool && m.partner)) {
    const ids = [m.me, m.partner.id].sort((a, b) => a - b), k = ids.join("+");
    const p = pairs.get(k) ?? { ids, n: 0, w: 0 };
    p.n++;
    if (m.result === 1) p.w++;
    pairs.set(k, p);
  }
  const ps = [...pairs.values()].filter((p) => p.ids.every(publicOk));
  (story.pairs ??= []).push({ pool, list: top(ps, 5, (p) => p.w).map((p) => ({ players: p.ids.map(P), wins: p.w, losses: p.n - p.w })) });
}
{
  // Every meeting of two players on opposite sides, in any discipline (a doubles match counts for each opposing pair)
  const meet = new Map();
  for (const m of matches) {
    const mine = [m.me, ...(m.partner ? [m.partner.id] : [])], won = m.result === 1, s = parseScore(m.score);
    for (const a of mine)
      for (const o of m.opponents) {
        const ids = [a, o.id].sort((x, y) => x - y), k = ids.join("-"), first = a === ids[0];
        const r = meet.get(k) ?? { ids, n: 0, singles: 0, w: [0, 0], pts: [0, 0] };
        r.n++;
        if (!m.partner) r.singles++;
        r.w[won === first ? 0 : 1]++;
        for (const [x, y] of s) [r.pts[0], r.pts[1]] = [r.pts[0] + (first ? x : y), r.pts[1] + (first ? y : x)];
        meet.set(k, r);
      }
  }
  const singlesOnly = new Map();
  for (const m of matches.filter((m) => SINGLES.includes(m.pool))) {
    const ids = [m.me, m.opponents[0].id].sort((x, y) => x - y), k = ids.join("-"), first = m.me === ids[0];
    const r = singlesOnly.get(k) ?? { ids, n: 0, w: [0, 0], pts: [0, 0] };
    r.n++;
    r.w[(m.result === 1) === first ? 0 : 1]++;
    for (const [x, y] of parseScore(m.score)) [r.pts[0], r.pts[1]] = [r.pts[0] + (first ? x : y), r.pts[1] + (first ? y : x)];
    singlesOnly.set(k, r);
  }
  const rivals = [...meet.values()].filter((r) => r.ids.every(publicOk));
  const sr = [...singlesOnly.values()].filter((r) => r.ids.every(publicOk));
  const rOut = (r) => ({ players: r.ids.map(P), wins: r.w, points: r.pts, meetings: r.n, ...(r.singles != null ? { singles: r.singles } : {}) });
  story.rivalries = {
    most: top(rivals, 10, (r) => r.n + r.singles / 1000).map(rOut),
    mostSingles: top(sr, 10, (r) => r.n).map(rOut),
    // 4+ meetings, wins level or one apart, then the closest points
    closest: top(sr.filter((r) => r.n >= 4 && Math.abs(r.w[0] - r.w[1]) <= 1), 10, (r) => r.n - (Math.abs(r.pts[0] - r.pts[1]) / (r.pts[0] + r.pts[1])) * 10).map(rOut),
  };
}

// ---------------------------------------------------------------- clubs and regions
const clubOf = (id) => players.get(id)?.club;
{
  const cb = new Map();
  const C = (c) => cb.get(c) ?? cb.set(c, { c, matches: 0, players: new Set(), newcomers: 0, gain: [] }).get(c);
  for (const [id, p] of per) {
    const c = C(clubOf(id));
    c.players.add(id);
    c.matches += Object.values(p.pools).flat().length;
  }
  for (const id of newcomers) C(clubOf(id)).newcomers++;
  for (const pool of SINGLES) for (const g of gains[pool]) C(clubOf(g.id)).gain.push(g.gain);
  const cs = [...cb.values()].filter((c) => c.c && !/\(/.test(c.c));
  story.clubs = {
    busiest: top(cs, 5, (c) => c.matches).map((c) => ({ name: c.c, value: c.matches })),
    players: top(cs, 5, (c) => c.players.size).map((c) => ({ name: c.c, value: c.players.size })),
    newcomers: top(cs, 5, (c) => c.newcomers).map((c) => ({ name: c.c, value: c.newcomers })),
    // The average singles gain of the club's improvers (8+ of them)
    improved: top(cs.filter((c) => c.gain.length >= 8), 5, (c) => avg(c.gain)).map((c) => ({ name: c.c, value: Math.round(avg(c.gain)), players: c.gain.length })),
  };
}
{
  // A region's strength: the average, over the 5 disciplines, of its 10 best active players' average rating
  const regionOfPlayer = (id) => regionOfClub.get(clubOf(+id)) ?? null;
  const strength = (day) => {
    const res = new Map();
    for (const pool of POOLS) {
      const by = new Map();
      for (const id of playedDays.get(pool).keys()) {
        const r = regionOfPlayer(id);
        if (!r || !activeAt(pool, id, day)) continue;
        const x = ratingAt(pool, id, day);
        if (x != null) (by.get(r) ?? by.set(r, []).get(r)).push(x);
      }
      for (const [r, list] of by) {
        const t = list.sort((a, b) => b - a).slice(0, 10);
        if (t.length === 10) (res.get(r) ?? res.set(r, []).get(r)).push(avg(t));
      }
    }
    return new Map([...res].filter(([, v]) => v.length === POOLS.length).map(([r, v]) => [r, avg(v)]));
  };
  const s0 = strength(startDay), s1 = strength(lastDay);
  const rank0 = [...s0].sort((a, b) => b[1] - a[1]).map(([r]) => r);
  const reg = new Map();
  const R_ = (r) => reg.get(r) ?? reg.set(r, { r, players: new Set(), matches: 0, newcomers: 0, gain: [] }).get(r);
  for (const [id, p] of per) {
    const r = regionOfPlayer(id);
    if (!r) continue;
    R_(r).players.add(id);
    R_(r).matches += Object.values(p.pools).flat().length;
  }
  for (const id of newcomers) if (regionOfPlayer(id)) R_(regionOfPlayer(id)).newcomers++;
  for (const pool of POOLS) for (const g of gains[pool]) if (regionOfPlayer(g.id)) R_(regionOfPlayer(g.id)).gain.push(g.gain);
  story.regions = {
    strongest: [...s1].sort((a, b) => b[1] - a[1]).map(([r, v]) => ({ name: r, rating: Math.round(v), before: Math.round(s0.get(r)), rankBefore: rank0.indexOf(r) + 1 })),
    performance: top([...reg.values()].filter((x) => x.gain.length), 20, (x) => avg(x.gain)).map((x) => ({ name: x.r, gain: Math.round(avg(x.gain)), players: x.players.size, matchesEach: +(x.matches / x.players.size).toFixed(1), newcomers: x.newcomers })),
  };
  // Each region's strongest clubs: the average of their standard scores in the disciplines they're listed in (3+)
  const regionOf = regionLookup();
  const rc = J("ratings.json").clubs;
  const z = new Map();
  for (const pool of POOLS) {
    const list = rc[pool], mean = avg(list.map((c) => c.strength)), sd = Math.sqrt(avg(list.map((c) => (c.strength - mean) ** 2)));
    for (const c of list) (z.get(c.club) ?? z.set(c.club, []).get(c.club)).push((c.strength - mean) / sd);
  }
  const clubsBy = new Map();
  for (const [club, scores] of z) {
    const r = regionOf(club);
    if (r && scores.length >= 3) (clubsBy.get(r) ?? clubsBy.set(r, []).get(r)).push({ name: club, score: avg(scores) });
  }
  for (const r of story.regions.strongest) r.clubs = top(clubsBy.get(r.name) ?? [], 3, (c) => c.score).map((c) => c.name);
}

// ---------------------------------------------------------------- against the year before
// Who played, what was played, and what grew: the players by gender and age, those back from the year before, the
// Norwegian clubs with a player (by each player's club now), each discipline's matches and the share won as an upset
// (under 25 %, as the tournaments' upsets count them); and the tournaments and clubs with the most players more than
// the year before (only those that grew)
{
  const who = (ids, year) => {
    const list = [...ids];
    return {
      men: list.filter((id) => players.get(id)?.gender === "M").length,
      women: list.filter((id) => players.get(id)?.gender === "K").length,
      juniors: list.filter((id) => isJuniorIn(id, year)).length,
      seniors: list.filter((id) => !isJuniorIn(id, year)).length,
      clubs: new Set(list.map(clubOf).filter((c) => c && !/\(/.test(c))).size,
    };
  };
  const now = who(per.keys(), Y), last = who(perLast.keys(), LAST);
  const lastList = [...uniqueLast.values()];
  const upsetShare = (list) => {
    const sc = list.filter((m) => parseScore(m.score).length && Number.isFinite(m.winChance));
    return +(sc.filter((m) => (m.result === 1 ? m.winChance : 1 - m.winChance) < 0.25).length / sc.length).toFixed(3);
  };
  story.compare = {
    pools: Object.fromEntries(POOLS.map((pool) => [pool, [matches.filter((m) => m.pool === pool).length, lastList.filter((m) => m.pool === pool).length]])),
    players: Object.fromEntries(Object.keys(now).map((k) => [k, [now[k], last[k]]])),
    returning: [...per.keys()].filter((id) => perLast.has(id)).length,
    lastPlayers: perLast.size,
    upsetShare: [upsetShare(matches), upsetShare(lastList)],
  };
  // A tournament's editions by its name without the year ("Alta Open 2026" and "Alta Open 2025"); a name held more
  // than once a year is left out (which edition to compare with isn't known)
  const editions = (byPlayer) => {
    const t = new Map();
    for (const [id, pools] of byPlayer)
      for (const m of Object.values(pools).flat()) {
        const k = tId(m) && eventName(m).toLowerCase().replace(/\b(19|20)\d{2}(\/\d{2,4})?\b/g, "").replace(/\s+/g, " ").trim();
        if (!k) continue;
        const e = t.get(k) ?? t.set(k, { name: eventName(m), ids: new Set(), players: new Set() }).get(k);
        e.ids.add(tId(m));
        e.players.add(id);
      }
    return new Map([...t].filter(([, e]) => e.ids.size === 1));
  };
  const tNow = editions([...per].map(([id, p]) => [id, p.pools])), tLast = editions(perLast);
  const grew = [...tNow].filter(([k]) => tLast.has(k)).map(([k, e]) => ({ name: e.name, players: e.players.size, before: tLast.get(k).players.size }));
  const clubCount = (ids) => {
    const c = new Map();
    for (const id of ids) {
      const club = clubOf(id);
      if (club && !/\(/.test(club)) c.set(club, (c.get(club) ?? 0) + 1);
    }
    return c;
  };
  const cNow = clubCount(per.keys()), cLast = clubCount(perLast.keys());
  const clubsGrew = [...cNow].filter(([c]) => cLast.has(c)).map(([name, n]) => ({ name, players: n, before: cLast.get(name) }));
  // The active players' demographics, each [this year, the year before]: by age group and gender (the register's;
  // birth year known), the median age, the women's share and the ages from youngest to oldest (no names); and by
  // region (their club's now): players, women and juniors
  const AGES = [["u11", 0, 10], ["u13", 11, 12], ["u15", 13, 14], ["u17", 15, 16], ["u19", 17, 18], ["19", 19, 29], ["30", 30, 39], ["40", 40, 49], ["50", 50, 59], ["60", 60, 200]];
  const demo = (ids, year) => {
    const list = [...ids];
    const ages = list.map((id) => age(id, year)).filter((a) => a !== null && a >= 4 && a <= 100).sort((x, y) => x - y);
    const gendered = list.filter((id) => players.get(id)?.gender);
    const regions = new Map();
    for (const id of list) {
      const r = regionOfClub.get(clubOf(id));
      if (!r) continue;
      const x = regions.get(r) ?? regions.set(r, { players: 0, women: 0, juniors: 0 }).get(r);
      x.players++;
      if (players.get(id)?.gender === "K") x.women++;
      if (isJuniorIn(id, year)) x.juniors++;
    }
    return {
      groups: AGES.map(([, lo, hi]) => ["M", "K"].map((g) => gendered.filter((id) => players.get(id).gender === g && age(id, year) !== null && age(id, year) >= lo && age(id, year) <= hi).length)),
      median: ages[Math.floor(ages.length / 2)],
      mean: +avg(ages).toFixed(1),
      youngest: ages[0],
      oldest: ages[ages.length - 1],
      womenShare: +(gendered.filter((id) => players.get(id).gender === "K").length / gendered.length).toFixed(3),
      regions,
    };
  };
  const dNow = demo(per.keys(), Y), dLast = demo(perLast.keys(), LAST);
  const pair = (k) => [dNow[k], dLast[k]];
  story.demographics = {
    ages: AGES.map(([key], i) => ({ key, men: [dNow.groups[i][0], dLast.groups[i][0]], women: [dNow.groups[i][1], dLast.groups[i][1]] })),
    median: pair("median"),
    mean: pair("mean"),
    youngest: pair("youngest"),
    oldest: pair("oldest"),
    womenShare: pair("womenShare"),
    regions: [...dNow.regions]
      .map(([name, x]) => {
        const l = dLast.regions.get(name) ?? { players: 0, women: 0, juniors: 0 };
        return { name, players: [x.players, l.players], women: [x.women, l.women], juniors: [x.juniors, l.juniors] };
      })
      .sort((a, b) => b.players[0] - a.players[0]),
  };
  story.growth = {
    tournaments: top(grew.filter((x) => x.players > x.before), 5, (x) => x.players - x.before),
    clubs: top(clubsGrew.filter((x) => x.players > x.before), 5, (x) => x.players - x.before),
  };
}

// Missed: the best of last year's combined rankings (men, women) who played no match this year (Norwegian club, U13+)
{
  const ranked = Object.fromEntries(
    POOLS.map((pool) => [
      pool,
      [...playedDays.get(pool).keys()]
        .filter((id) => poolOk(pool, id) && activeAt(pool, id, startDay) && players.get(id)?.gender)
        .map((id) => ({ id, rating: ratingAt(pool, id, startDay), gender: players.get(id).gender }))
        .filter((p) => p.rating != null),
    ]),
  );
  const combined = combinedRanking(ranked);
  const thisYear = new Set(POOLS.flatMap((pool) => [...playedDays.get(pool)].filter(([, days]) => days.some((d) => d.startsWith(Y))).map(([id]) => id)));
  const POOLS_OF = { M: ["men", "mensDoubles", "mixedDoubles"], K: ["women", "womensDoubles", "mixedDoubles"] };
  story.missing = {};
  for (const [gender, key] of [["M", "men"], ["K", "women"]]) {
    const list = combined[gender].list.filter((p) => !thisYear.has(p.id) && players.get(p.id)?.club && !FOREIGN_CLUB(p.id) && publicOk(p.id)).slice(0, 5);
    story.missing[key] = list.map((p) => ({ player: P(p.id), rank: p.rank, ratings: Object.fromEntries(POOLS_OF[gender].map((pool, i) => [pool, p.entries[i]?.rating ?? null]).filter(([, r]) => r != null)) }));
  }
}

// ---------------------------------------------------------------- what the story still waits for
// The year's tournaments not saved from badmintonportalen yet (fetch-portalen.mjs's list, with their last days), and
// those with a draw (Cup2000) not over or without a result on the site: by their last day. One that ended over three
// weeks ago without results isn't waited for any longer.
const waiting = new Map();
{
  const ends = existsSync(`${DATA}/cache/tournament-ends.json`) ? J("cache/tournament-ends.json") : {};
  const unsaved = existsSync(`${DATA}/cache/unsaved-tournaments.json`) ? J("cache/unsaved-tournaments.json") : [];
  const drawn = new Map(index.filter((t) => t.portalenId).map((t) => [t.portalenId, t]));
  const longAgo = new Date(Date.parse(today) - 21 * 864e5).toISOString().slice(0, 10);
  const wanted = (end) => end?.startsWith(Y) && end >= longAgo;
  for (const u of unsaved) {
    const t = drawn.get(u.id), end = t?.endDate ?? ends[u.id];
    // On the site already: a draw whose results were rated before badmintonportalen had them (cup2000-results.mjs)
    if (!wanted(end) || t?.cancelled || (t?.played > 0 && end < today)) continue;
    waiting.set(`P${u.id}`, { name: t ? cleanName(t.name) : cleanName(u.title.replace(/^([^:]+): /, "$1 ")), startDate: t?.startDate ?? null, endDate: end });
  }
  for (const t of index) {
    if (t.cancelled || !wanted(t.endDate) || t.played > 0 || (t.portalenId && waiting.has(`P${t.portalenId}`))) continue;
    // Saved without results: still waited for while recent
    if (t.portalenId && existsSync(`${DATA}/portalen/${t.portalenId}.json`) && J(`portalen/${t.portalenId}.json`).matches.length) continue;
    waiting.set(`C${t.cup2000Id}`, { name: cleanName(t.name), startDate: t.startDate ?? null, endDate: t.endDate });
  }
}

mkdirSync(OUT, { recursive: true });
writeFileSync(`${OUT}/${Y}.json`, JSON.stringify(story));
writeFileSync(`${OUT}/${Y}-waiting.json`, JSON.stringify({ tournaments: [...waiting.values()].sort((a, b) => a.endDate.localeCompare(b.endDate) || a.name.localeCompare(b.name, "nb")) }));
console.log(`Year in review ${Y}: ${matches.length} matches, ${tournaments.size} tournaments, ${per.size} players; waiting for ${waiting.size} tournaments`);
