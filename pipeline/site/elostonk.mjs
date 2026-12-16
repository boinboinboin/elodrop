// EloStonk, the site's fantasy game (README: "EloStonk"): the files the game reads, written by export.mjs into
// export/elostonk/ and uploaded with the rest of the site's data.
//
// A round runs Friday to Thursday (Norwegian days) and locks at 14:00 on its Friday. A player's points in a round
// are how much better than expected they did in its matches, over every discipline, by the match's day: each match
// scores 100 × (result − their chance of winning it), so a win at a 20 % chance is +80, a win at 90 % +10 and a loss at
// 90 % −90 (a draw: 0.5). That is what moves a rating, but on the same scale at every level: the rating change itself is
// up to 3 times bigger for low ratings (rules.mjs, the current rating multiplier), which would make picking low-rated
// players the whole game. Losses count, so points can be negative.
//
// From the round of NEW_SCORING_FROM (a new season: the rounds before keep their scoring, as their squads were picked
// under it), points are a tenth of that, 10 × (result − chance) a match, and a tournament scores by placement:
//   - Placement: each class the player played (an entry: them, or their pair, in one event) scores how much further
//     they got than the draw analysis expected (upcoming.mjs: the actual draw played 20,000 times, with those who
//     withdrew before playing a match out: `early`, else `actual`): PLACEMENT per knockout round (`progress`) and per
//     group place (`groupRank`). Instead of its matches' points: how far a player gets, not how many matches they play,
//     so favourites, who play the most, aren't ahead for it. The values were fitted on 2026's tournament entries to
//     match the per-match points on average.
//   - Settled: an entry whose side wasn't settled and certain at its first match (10+ matches, RD within the upsets'
//     limit; marked `sure` in data/matches by rate.mjs) has a rating too unsure to measure it by: its group places
//     don't count (its knockout rounds do), and it gets no deep-run extra.
//   - A deep run: a settled entry DEEP_RUN × d(d − 1) more for d > 1 knockout rounds over expected: +3 at 2, +9 at 3.
//   - Upsets: every match won as an upset (the weekly upsets' rule: a decisive match between settled players, won with
//     under an even chance; marked `upset` in data/matches by rate.mjs) 10 × (0.5 − chance) more: +0.2 at 48 %, +3 at
//     20 %. So underdogs are worth picking, most of all real ones, rather than players in many close matches.
//   - Team matches, and tournament events without a played analysis (no draw, or results still missing), score match
//     by match. An entry's points go to the round of its first match.
// Only players who can be picked are scored:
// 18 or older this year (a known birth year), and active in a discipline (a match in the last 12 months) or rated in
// all three of their own gender's disciplines (singles, doubles and mixed), so a player back from a break can be picked before their first match.
//
//   elostonk/players.json         { minAge, rounds: [the last ROUNDS Fridays, newest first], tournaments: { cup2000Id:
//                                  [name, startDate] } (drawn, not over), teamMatches: { Friday: [[division, home,
//                                  away], …] } (the senior team matches of the weekends ahead, Friday to Sunday: the
//                                  round under way's, if not over, and the next two; only those that have any),
//                                  scheduled: { Friday: whether the round has a tournament or a senior team match on
//                                  any of its days } (the next two rounds; the database skips the Thursday reminder
//                                  before a round without), players: [[id, name, club, gender, { pool: rating },
//                                  [points in each of those rounds, to a tenth as in the round files, so a squad's
//                                  players add up to its score], [cup2000Id, …]], …] }
//                                  Only what the game's page shows, each tournament named once: it's loaded by every
//                                  visitor of the page, straight from the data bucket (free traffic, not Vercel's).
//   elostonk/rounds/<Friday>.json { round, final, points: { id: [points, matches] } } for the last SCORED rounds: late
//                                  results change a recent round, so each is written again until it's final (3 weeks)
//
// The game's database (Supabase, supabase/migrations/*_elostonk.sql) imports both every night (stonk_import()).
// No generatedAt in them: a file whose content hasn't changed isn't uploaded again.

/** The youngest age a player can be picked at (in step with the database's stonk_min_age setting) */
export const MIN_AGE = 18;
/** Rounds in players.json (each player's recent points) and rounds written as files (still changing with late results) */
const ROUNDS = 8;
const SCORED = 6;
/** A round is final this many days after it ended */
const FINAL_DAYS = 21;
/** The first round of the new scoring (its Friday), and of its season (spring 2027) */
export const NEW_SCORING_FROM = "2027-01-01";
/** Placement's points: per knockout round over expected (without groups), and with groups per group place and per
 *  knockout round, and per place in an event that is one group */
export const PLACEMENT = { round: 6, groupPlace: 6, groupRound: 3, onePlace: 7 };
/** The deep-run extra: DEEP_RUN × d(d − 1) for d > 1 knockout rounds over expected */
const DEEP_RUN = 1.5;

/** A match won as an upset: 10 × (0.5 − chance) more (from NEW_SCORING_FROM) */
export const upsetBonus = (m) => (m.upset ? 10 * (0.5 - m.winChance) : 0);

/** One match's points in a round, scored match by match: 100 × (result − chance); from NEW_SCORING_FROM a tenth, and the upset bonus */
export function matchPoints(m, round) {
  return round < NEW_SCORING_FROM ? 100 * (m.result - m.winChance) : 10 * (m.result - m.winChance) + upsetBonus(m);
}

/**
 * An entry's placement points (from NEW_SCORING_FROM): `event` and `entry` as in the draw analysis (a played event, the
 * entry with its result), `sure` whether its side was settled and certain at its first match.
 */
export function placementPoints(event, entry, sure) {
  const expected = entry.early ?? entry.actual;
  const rounds = entry.result.progress - expected.progress;
  const deep = sure && rounds > 1 ? DEEP_RUN * rounds * (rounds - 1) : 0;
  if (!event.groups.length) return PLACEMENT.round * rounds + deep;
  const places = sure && expected.groupRank && entry.result.groupRank ? expected.groupRank - entry.result.groupRank : 0;
  // One group: its places are the whole event (`progress` is its wins there)
  if (event.singleGroup) return PLACEMENT.onePlace * places;
  return PLACEMENT.groupRound * rounds + PLACEMENT.groupPlace * places + deep;
}

/**
 * Rated in singles, doubles and mixed, in their own gender's disciplines (as the rankings: README "Men's and women's
 * disciplines rank their own gender"), so a woman who has only played men's singles (when there were too few for
 * women's singles) isn't rated in singles. An unknown gender rules nothing out.
 */
const OWN = { M: ["men", "mensDoubles"], K: ["women", "womensDoubles"] };
function ratedInAll(entries, gender) {
  if (!("mixedDoubles" in entries)) return false;
  const [singles, doubles] = OWN[gender] ? OWN[gender].map((pool) => [pool]) : [["men", "women"], ["mensDoubles", "womensDoubles"]];
  return singles.some((pool) => pool in entries) && doubles.some((pool) => pool in entries);
}

/** A day ("2026-11-20") moved by `n` days */
const addDays = (day, n) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
/** The round a day is in: its Friday */
export function roundOf(day) {
  const weekday = new Date(`${day}T00:00:00Z`).getUTCDay(); // Sunday 0 … Saturday 6
  return addDays(day, -((weekday - 5 + 7) % 7));
}
/** Today in Norway */
export const osloToday = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Oslo" });

/**
 * The game's files. `byPlayer`: id → { pool: rating entry } (ratings.json); `matchesOf(id)`: the player's match logs per
 * pool (data/matches/<id>.json); `birthYears`: id → year; `tournaments`: the drawn tournaments (upcoming.json's) with
 * `entriesOf(cup2000Id)` giving each one's analysis (its events): the entries of those not over yet, and the played
 * events' placements; `fixtures`: the senior team matches from today on (data/team-fixtures.json, team-matches.mjs);
 * `coming`: the season plan's tournaments not over yet, [{ start, end }] (export.mjs, from fetch-portalen.mjs's caches).
 */
export function stonkFiles({ byPlayer, matchesOf, birthYears, tournaments, entriesOf, fixtures = [], coming = [], today = osloToday() }) {
  const youngest = +today.slice(0, 4) - MIN_AGE;
  const current = roundOf(today);
  const rounds = Array.from({ length: ROUNDS }, (_, i) => addDays(current, -7 * i));
  const first = rounds.at(-1);

  // The played events' entries in the rounds, for placement: "<player id>|<portalenId>|<pool>" → [event, entry]
  const placed = new Map();
  for (const t of tournaments ?? []) {
    if (t.cancelled || !t.portalenId || !t.startDate || (t.endDate ?? t.startDate) < first || t.startDate > today) continue;
    for (const e of entriesOf(t.cup2000Id)?.events ?? []) {
      if (!e.played || e.resultsMissing) continue;
      for (const entry of e.entries) if (entry.result) for (const p of entry.players) if (p.id) placed.set(`${p.id}|${t.portalenId}|${e.pool}`, [e, entry]);
    }
  }

  // Who can be picked, and their points per round
  const eligible = [];
  const points = new Map(rounds.map((r) => [r, {}]));
  for (const [id, entries] of byPlayer) {
    const born = birthYears[id];
    const list = Object.values(entries);
    if (!born || born > youngest || !(list.some((p) => p.active) || ratedInAll(entries, list[0].gender))) continue;
    const perRound = new Map();
    const add = (round, p, n) => {
      if (!points.has(round)) return;
      const [was, count] = perRound.get(round) ?? [0, 0];
      perRound.set(round, [was + p, count + n]);
    };
    const logs = matchesOf(id);
    const byEntry = new Map(); // a played event's matches (placement), newest first
    for (const pool of Object.keys(entries)) {
      for (const m of logs[pool]?.all ?? []) {
        if (m.day < first) break; // newest first
        const key = m.key.startsWith("T") ? `${id}|${m.key.slice(1, m.key.indexOf(" "))}|${pool}` : null;
        if (key && placed.has(key)) {
          if (!byEntry.has(key)) byEntry.set(key, []);
          byEntry.get(key).push(m);
        } else add(roundOf(m.day), matchPoints(m, roundOf(m.day)), 1);
      }
    }
    for (const [key, matches] of byEntry) {
      const opening = matches.at(-1);
      const round = roundOf(opening.day);
      if (round < NEW_SCORING_FROM) for (const m of matches) add(roundOf(m.day), matchPoints(m, roundOf(m.day)), 1);
      else {
        const [event, entry] = placed.get(key);
        add(round, placementPoints(event, entry, !!opening.sure) + matches.reduce((sum, m) => sum + upsetBonus(m), 0), matches.length);
      }
    }
    for (const [round, [p, n]] of perRound) points.get(round)[id] = [Math.round(p * 10) / 10, n];
    eligible.push({ id, entries, perRound });
  }

  // The drawn tournaments not over yet, and who is entered in each
  const drawn = {}; // cup2000Id → [name, startDate]
  const upcoming = new Map(); // player id → [cup2000Id, …]
  for (const t of [...(tournaments ?? [])].sort((a, b) => (a.startDate ?? "").localeCompare(b.startDate ?? ""))) {
    if (t.cancelled || !t.startDate || (t.endDate ?? t.startDate) < today) continue;
    const ids = new Set();
    for (const e of entriesOf(t.cup2000Id)?.events ?? []) for (const entry of e.entries) if (!entry.withdrew) for (const p of entry.players) if (p.id) ids.add(p.id);
    if (!ids.size) continue;
    drawn[t.cup2000Id] = [t.name, t.startDate];
    for (const id of ids) {
      if (!upcoming.has(id)) upcoming.set(id, []);
      upcoming.get(id).push(t.cup2000Id);
    }
  }

  const players = eligible
    .map(({ id, entries, perRound }) => {
      const list = Object.values(entries);
      return [
        id,
        list[0].name,
        list[0].club ?? null,
        list[0].gender ?? null,
        Object.fromEntries(Object.entries(entries).map(([pool, p]) => [pool, Math.round(p.rating)])),
        rounds.map((r) => (perRound.has(r) ? Math.round(perRound.get(r)[0] * 10) / 10 : 0)),
        upcoming.get(id) ?? [],
      ];
    })
    .sort((a, b) => a[1].localeCompare(b[1], "nb"));

  // The weekends' team matches ahead: who plays, though not who's in the lineups (they aren't known ahead)
  const teamMatches = {};
  for (const friday of [current, addDays(current, 7), addDays(current, 14)]) {
    const weekend = (Array.isArray(fixtures) ? fixtures : []).filter((f) => f.time.slice(0, 10) >= friday && f.time.slice(0, 10) <= addDays(friday, 2) && f.time.slice(0, 10) >= today);
    if (weekend.length) teamMatches[friday] = weekend.map((f) => [f.division, f.home, f.away]);
  }

  // Whether the next two rounds have any play (a tournament on any of its days, or a team match), for the reminder
  const scheduled = {};
  for (const friday of [addDays(current, 7), addDays(current, 14)]) {
    const thursday = addDays(friday, 6);
    scheduled[friday] =
      coming.some((t) => t.start <= thursday && t.end >= friday) ||
      (Array.isArray(fixtures) ? fixtures : []).some((f) => f.time.slice(0, 10) >= friday && f.time.slice(0, 10) <= thursday);
  }

  const files = [{ path: "elostonk/players.json", value: { minAge: MIN_AGE, rounds, tournaments: drawn, teamMatches, scheduled, players } }];
  for (const round of rounds.slice(0, SCORED)) {
    const final = addDays(round, 6 + FINAL_DAYS) < today;
    files.push({ path: `elostonk/rounds/${round}.json`, value: { round, final, points: points.get(round) } });
  }
  return files;
}
