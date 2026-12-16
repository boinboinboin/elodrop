// A member's own year in review (the personal part of the year in review): worked out from their player file (each
// discipline's weekly ratings and ranks, their badges), their matches and the tournaments they played that year
// (their draws' luck and how far they got), with the public story's numbers for how they compare, and their year
// before's numbers beside this year's. It's their own, so
// it tells the whole year, falls and losses too, though it leads with the best of it.
// app/api/players/[id]/year/[year] serves it; PersonalSlides.tsx plays it.
import { YEAR_METRICS, type StoryPlayer, type YearEveryone, type YearMetric } from "@/components/year-in-review/types";
import type { Match, Player, Pool, Tournament } from "@/types";
import type { BadgeView } from "@/utils/dashboard";
import { type RatingClass, classOf } from "@/utils/classes";

const POOLS: Pool[] = ["men", "women", "mensDoubles", "womensDoubles", "mixedDoubles"];
/** How many of a list are kept (the top five upsets, partners…) */
const TOP = 5;

/** A match of theirs: the score from their side, the opponents with their ratings then */
export type PersonalMatch = {
  day: string;
  event: string;
  pool: Pool;
  score: string;
  /** The points of every set together */
  points: number;
  /** Their side's chance of winning, before the match */
  chance: number;
  won: boolean;
  partner: StoryPlayer | null;
  opponents: (StoryPlayer & { rating: number })[];
};

/** A badge earned in the year, at the level it reached, with the badge's every level (a milestone) */
export type PersonalBadge = BadgeView & {
  /** A milestone's number (matches played, wins in a row) */
  value?: number;
  /** The level it reached */
  level?: number;
  /** The milestone's levels, lowest first, those reached marked */
  levels?: { level: number; title: string; art: string | null; reached: boolean }[];
};

/** An event in a tournament: where they got to */
export type PersonalPlacing = { tournament: string; className: string; pool: Pool };

/** A year's matches in numbers (`comebacks`: wins after losing the first set; `upsetWins`: wins with under an even chance) */
export type PersonalTotals = { matches: number; wins: number; tournaments: number; teamMatches: number; sets: number; setsWon: number; points: number; pointsWon: number; opponents: number; days: number; threeSetters: number; comebacks: number; upsetWins: number };

/** How they played a year, as shares: each discipline's wins, the three-setters', the tight sets' (won or lost by 2 points) and the points won */
export type PersonalGame = {
  pools: Partial<Record<Pool, { wins: number; matches: number }>>;
  threeSetters: { wins: number; matches: number };
  tightSets: { wins: number; sets: number };
  points: { won: number; played: number };
};

/**
 * Their rank in a count among all the year's players (any age, any club), and among those of their gender; the year
 * before's too when they played then. 1 + the players with more, so a tie shares a rank.
 */
export type PersonalRank = {
  metric: YearMetric;
  value: number;
  rank: number;
  of: number;
  gender: "M" | "K" | null;
  genderRank: number | null;
  genderOf: number | null;
  last: { value: number; rank: number; of: number } | null;
};

export type PersonalStory = {
  year: number;
  player: StoryPlayer;
  totals: PersonalTotals;
  /** Matches in each month, January first */
  months: number[];
  /** The year before, to compare with: the same numbers, and the share of its players who played fewer (null: none known); null when they played no match in it */
  last: (PersonalTotals & { year: number; months: number[]; moreThan: number | null }) | null;
  /** The day with the most matches */
  busiestDay: { day: string; matches: number; wins: number } | null;
  /** The share of the year's players who played fewer matches (0–1) */
  moreThan: number;
  /** Their rank in each count among all the year's players (empty when the story has no one's counts) */
  ranks: PersonalRank[];
  /** How they played, this year and the year before (null: no match then) */
  game: { now: PersonalGame; last: PersonalGame | null };
  /** Each discipline they played: its ratings at the year's start and end, its peak, ranks and the week-by-week line */
  pools: {
    pool: Pool;
    matches: number;
    wins: number;
    /** The rating before the year's first week (null: their first matches in it were this year) */
    before: number | null;
    after: number;
    peak: number;
    rankBefore: number | null;
    rankAfter: number | null;
    /** The rating each week, from the last week of the year before (or their first) to the year's last */
    weeks: number[];
    class: RatingClass;
  }[];
  /** The wins against the longest odds (under 50 %), the longest first */
  upsets: PersonalMatch[];
  /** The wins against the highest rated opponents (a pair: their average), the highest first */
  bestWins: (PersonalMatch & { strength: number })[];
  /** The matches with the most points, the most first */
  longest: PersonalMatch[];
  /** Tight matches: the three-setters' and the tight sets' (won or lost by 2 points) record, and the wins after losing the first set */
  tight: { threeSetters: { wins: number; losses: number }; sets: { wins: number; losses: number }; comebacks: number };
  /** The most wins in a row in one discipline (2+) */
  streak: { pool: Pool; wins: number; from: string; to: string } | null;
  /** Every tournament, the most rating gained first */
  tournaments: { name: string; day: string; gain: number; matches: number; wins: number }[];
  /** Events won, finals and semi-finals reached (in the tournaments with a page) */
  podiums: { won: PersonalPlacing[]; finals: PersonalPlacing[]; semis: PersonalPlacing[] };
  /** Their draws' luck (rounds further than a fair draw would have taken them), the luckiest first */
  draws: { tournament: string; event: string; luck: number }[];
  /** The doubles partners they played the most matches with (2+) */
  partners: { player: StoryPlayer; matches: number; wins: number; pool: Pool }[];
  /** The opponents they met most often (2+; a pair counts each) */
  opponents: { player: StoryPlayer; meetings: number; wins: number }[];
  /** The badges earned this year, newest first */
  badges: PersonalBadge[];
};

/** A score's sets, from their side; a set over 30 points is a typo and left out (as the pipeline's year story does) */
const parseScore = (s: string) => (s ? s.split(", ").map((x) => x.split("-").map(Number)).filter((x) => x.length === 2 && x.every(Number.isFinite) && Math.max(...x) <= 30) : []);
/** A tournament's name without the organiser twice ("Alta Alta Open") */
const once = (name: string) => name.replace(/^(\S+) (?=\1( |$))/, "");
/** An event's tournament: its name without the class in brackets, nor the organiser twice */
const tournamentOf = (event: string) => once(event.replace(/\s*\([^)]*\)$/, ""));
/** The badmintonportalen tournament id from a match's key ("T6964 40720 vs 43576"), null for a team match */
const tournamentId = (m: Match) => m.key?.match(/^T(\d+)/)?.[1] ?? null;
const who = (p: { id: number | null; name: string; club?: string | null }): StoryPlayer => ({ id: p.id ?? 0, name: p.name, club: p.club ?? null });
const weekIndex = (from: string, day: string) => Math.floor((Date.parse(day) - Date.parse(from)) / (7 * 864e5));
/** The most common value */
const mode = <T,>(values: T[]) => {
  const counts = new Map<T, number>();
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1])[0][0];
};

/** Their rank in every count, from everyone's counts (the year story's `everyone`); none when they're not in it */
export function ranksOf(everyone: YearEveryone | null | undefined, id: number): PersonalRank[] {
  const mine = everyone?.now[id];
  if (!everyone || !mine) return [];
  const gender = mine[0] === "M" || mine[0] === "K" ? mine[0] : null;
  /** 1 + those with more, and how many there are (of one gender, if given) */
  const place = (rows: Record<string, (string | number | null)[]>, i: number, value: number, only?: string) => {
    let above = 0, of = 0;
    for (const row of Object.values(rows)) {
      if (only && row[0] !== only) continue;
      of++;
      if ((row[i] as number) > value) above++;
    }
    return { rank: above + 1, of };
  };
  const lastRow = everyone.last[id];
  return YEAR_METRICS.flatMap((metric) => {
    const i = everyone.metrics.indexOf(metric) + 1;
    if (!i) return [];
    const value = mine[i] as number;
    const all = place(everyone.now, i, value);
    const own = gender ? place(everyone.now, i, value, gender) : null;
    const last = lastRow ? { value: lastRow[i] as number, ...place(everyone.last, i, lastRow[i] as number) } : null;
    return [{ metric, value, ...all, gender, genderRank: own?.rank ?? null, genderOf: own?.of ?? null, last }];
  });
}

export function personalStory(
  year: number,
  player: Player,
  matchesByPool: Partial<Record<Pool, Match[]>>,
  tournaments: Tournament[],
  matchCounts: number[],
  lastMatchCounts: number[] | null,
  badges: PersonalBadge[],
  everyone?: YearEveryone | null,
): PersonalStory | null {
  const Y = String(year);
  const ofYear = (y: string) => {
    const list: (Match & { pool: Pool })[] = [];
    for (const pool of POOLS) for (const m of matchesByPool[pool] ?? []) if (m.day.startsWith(y)) list.push({ ...m, pool });
    return list;
  };
  const all = ofYear(Y);
  if (!all.length) return null;
  all.sort((a, b) => a.day.localeCompare(b.day));
  const won = (m: Match) => m.result === 1;
  const view = (m: Match & { pool: Pool }): PersonalMatch => ({
    day: m.day,
    event: once(m.event),
    pool: m.pool,
    score: m.score,
    points: parseScore(m.score).flat().reduce((a, b) => a + b, 0),
    chance: m.winChance,
    won: won(m),
    partner: m.partner ? who(m.partner) : null,
    opponents: m.opponents.map((o) => ({ ...who(o), rating: Math.round(o.rating) })),
  });

  // The numbers, this year's and the year before's
  const numbers = (list: (Match & { pool: Pool })[]) => {
    const sets = list.map((m) => parseScore(m.score));
    const months = Array.from({ length: 12 }, () => 0);
    for (const m of list) months[+m.day.slice(5, 7) - 1]++;
    const game: PersonalGame = { pools: {}, threeSetters: { wins: 0, matches: 0 }, tightSets: { wins: 0, sets: 0 }, points: { won: 0, played: 0 } };
    let setsWon = 0, comebacks = 0;
    list.forEach((m, i) => {
      const s = sets[i];
      const p = (game.pools[m.pool] ??= { wins: 0, matches: 0 });
      p.matches++;
      if (won(m)) p.wins++;
      if (s.length === 3) {
        game.threeSetters.matches++;
        if (won(m)) game.threeSetters.wins++;
      }
      if (s.length > 1 && s[0][0] < s[0][1] && won(m)) comebacks++;
      for (const [a, b] of s) {
        if (a > b) setsWon++;
        game.points.won += a;
        game.points.played += a + b;
        if (Math.abs(a - b) <= 2) {
          game.tightSets.sets++;
          if (a > b) game.tightSets.wins++;
        }
      }
    });
    const totals: PersonalTotals = {
      matches: list.length,
      wins: list.filter(won).length,
      tournaments: new Set(list.map(tournamentId).filter(Boolean)).size,
      teamMatches: list.filter((m) => m.key?.startsWith("L")).length,
      sets: sets.reduce((a, s) => a + s.length, 0),
      setsWon,
      points: game.points.played,
      pointsWon: game.points.won,
      opponents: new Set(list.flatMap((m) => m.opponents.map((o) => o.id ?? o.name))).size,
      days: new Set(list.map((m) => m.day)).size,
      threeSetters: sets.filter((s) => s.length === 3).length,
      comebacks,
      upsetWins: list.filter((m) => won(m) && m.winChance < 0.5).length,
    };
    return { totals, months, sets, game };
  };
  /** The share of a year's players who played fewer matches */
  const share = (counts: number[], n: number) => (counts.length ? counts.filter((c) => c < n).length / counts.length : 0);
  const { totals, months, sets, game } = numbers(all);
  const moreThan = share(matchCounts, totals.matches);
  const lastList = ofYear(String(year - 1));
  const lastNumbers = lastList.length ? numbers(lastList) : null;
  const last = lastNumbers && { year: year - 1, ...lastNumbers.totals, months: lastNumbers.months, moreThan: lastMatchCounts ? share(lastMatchCounts, lastNumbers.totals.matches) : null };
  const byDay = new Map<string, { day: string; matches: number; wins: number }>();
  for (const m of all) {
    const d = byDay.get(m.day) ?? { day: m.day, matches: 0, wins: 0 };
    d.matches++;
    if (won(m)) d.wins++;
    byDay.set(m.day, d);
  }
  const busiestDay = [...byDay.values()].sort((a, b) => b.matches - a.matches || b.wins - a.wins)[0];

  // Each discipline: the year's weeks of its history
  const pools: PersonalStory["pools"] = [];
  for (const pool of POOLS) {
    const played = all.filter((m) => m.pool === pool);
    const h = player.pools[pool]?.history;
    if (!played.length || !h) continue;
    const first = weekIndex(h.from, `${Y}-01-01`) - 1;
    const last = Math.min(h.ratings.length - 1, weekIndex(h.from, `${Y}-12-31`));
    const range = h.ratings.slice(Math.max(0, first), last + 1);
    const weeks = range.filter((r): r is number => r !== null).map(Math.round);
    if (!weeks.length) continue;
    const before = first >= 0 ? h.ratings[first] : null;
    const ranks = h.ranks ?? [];
    pools.push({
      pool,
      matches: played.length,
      wins: played.filter(won).length,
      before: before === null ? null : Math.round(before),
      after: weeks[weeks.length - 1],
      peak: Math.max(...weeks),
      rankBefore: first >= 0 ? (ranks[first] ?? null) : null,
      rankAfter: ranks[last] ?? null,
      weeks,
      class: classOf(weeks[weeks.length - 1]),
    });
  }

  // The best moments, and the longest matches
  const wins = all.filter(won);
  const upsets = wins.filter((m) => m.winChance < 0.5).sort((a, b) => a.winChance - b.winChance).slice(0, TOP).map(view);
  const strength = (m: Match) => m.opponents.reduce((a, o) => a + o.rating, 0) / m.opponents.length;
  const bestWins = [...wins].sort((a, b) => strength(b) - strength(a)).slice(0, TOP).map((m) => ({ ...view(m), strength: Math.round(strength(m)) }));
  const longest = all.filter((m) => parseScore(m.score).length).map(view).sort((a, b) => b.points - a.points).slice(0, TOP);
  const tight = { threeSetters: { wins: 0, losses: 0 }, sets: { wins: 0, losses: 0 }, comebacks: 0 };
  all.forEach((m, i) => {
    const s = sets[i];
    if (s.length === 3) tight.threeSetters[won(m) ? "wins" : "losses"]++;
    if (s.length > 1 && s[0][0] < s[0][1] && won(m)) tight.comebacks++;
    for (const [a, b] of s) if (Math.abs(a - b) <= 2) tight.sets[a > b ? "wins" : "losses"]++;
  });
  let streak: PersonalStory["streak"] = null;
  for (const pool of POOLS) {
    let run = 0, from = "";
    for (const m of all.filter((x) => x.pool === pool)) {
      if (won(m)) {
        if (!run) from = m.day;
        run++;
        if (run >= 2 && (!streak || run > streak.wins)) streak = { pool, wins: run, from, to: m.day };
      } else run = 0;
    }
  }

  // The tournaments: the rating each gained them, the luck of their draws, how far they got
  const names = new Map(tournaments.filter((t) => t.portalenId).map((t) => [String(t.portalenId), once(t.name)]));
  const byTournament = new Map<string, PersonalStory["tournaments"][number]>();
  for (const m of all) {
    const id = tournamentId(m);
    if (!id) continue;
    const t = byTournament.get(id) ?? { name: names.get(id) ?? tournamentOf(m.event), day: m.day, gain: 0, matches: 0, wins: 0 };
    t.gain += m.change;
    t.matches++;
    if (won(m)) t.wins++;
    byTournament.set(id, t);
  }
  const played = [...byTournament.values()].map((t) => ({ ...t, gain: Math.round(t.gain) })).sort((a, b) => b.gain - a.gain);
  const podiums: PersonalStory["podiums"] = { won: [], finals: [], semis: [] };
  const draws: PersonalStory["draws"] = [];
  for (const t of tournaments) {
    if (!t.startDate?.startsWith(Y)) continue;
    for (const e of t.events) {
      const entry = e.entries.find((x) => !x.withdrew && x.players.some((p) => p.id === player.id));
      if (!entry) continue;
      // How far they got, as the event's standings count it (utils/tournament.ts rounds, tableRows): the X classes by
      // their place, a knockout by the rounds reached (`progress` of `maxRounds`: the final is the last but one)
      const r = entry.result;
      const placing = { tournament: once(t.name), className: e.className, pool: e.pool };
      if (r?.win === 1) podiums.won.push(placing);
      else if (r && e.placement && r.place !== null) {
        if (r.place <= 2) podiums.finals.push(placing);
        else if (r.place < 5) podiums.semis.push(placing);
      } else if (r && e.knockout && e.maxRounds) {
        if (r.progress >= e.maxRounds - 1) podiums.finals.push(placing);
        else if (r.progress >= e.maxRounds - 2) podiums.semis.push(placing);
      }
      if (entry.luck) draws.push({ tournament: once(t.name), event: e.title ?? e.className, luck: Math.round(entry.luck.score * 100) / 100 });
    }
  }
  draws.sort((a, b) => b.luck - a.luck);

  // Their people: their partners, and the opponents met most
  const partners = new Map<number, { player: StoryPlayer; matches: number; wins: number; pools: Pool[] }>();
  const met = new Map<number, { player: StoryPlayer; meetings: number; wins: number }>();
  for (const m of all) {
    if (m.partner?.id) {
      const x = partners.get(m.partner.id) ?? { player: who(m.partner), matches: 0, wins: 0, pools: [] };
      x.matches++;
      x.pools.push(m.pool);
      if (won(m)) x.wins++;
      partners.set(m.partner.id, x);
    }
    for (const o of m.opponents) {
      if (!o.id) continue;
      const x = met.get(o.id) ?? { player: who(o), meetings: 0, wins: 0 };
      x.meetings++;
      if (won(m)) x.wins++;
      met.set(o.id, x);
    }
  }

  return {
    year,
    player: who(player),
    totals,
    months,
    last,
    busiestDay: busiestDay ?? null,
    moreThan,
    ranks: ranksOf(everyone, player.id),
    game: { now: game, last: lastNumbers?.game ?? null },
    pools,
    upsets,
    bestWins,
    longest,
    tight,
    streak,
    tournaments: played,
    podiums,
    draws,
    partners: [...partners.values()]
      .filter((x) => x.matches >= 2)
      .sort((a, b) => b.matches - a.matches || b.wins - a.wins)
      .slice(0, TOP)
      .map(({ pools: p, ...x }) => ({ ...x, pool: mode(p) })),
    opponents: [...met.values()]
      .filter((x) => x.meetings >= 2)
      .sort((a, b) => b.meetings - a.meetings || b.wins - a.wins)
      .slice(0, TOP),
    badges,
  };
}
