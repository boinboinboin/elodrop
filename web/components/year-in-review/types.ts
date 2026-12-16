// A year's story (the year in review): what everyone sees, from the year's results. Written by the pipeline
// (pipeline/site/year-story.mjs), served by /api/year/<year> once it opens. Players are U13 and up only (11 or older
// that year); `age` is given for juniors (under 19).
import type { Pool } from "@/types";

/** The year's tournaments the story still waits for (results not on the site yet, or not played yet), by last day */
export type YearWaiting = { tournaments: { name: string; startDate: string | null; endDate: string }[] };

export type StoryPlayer = { id: number; name: string; club: string | null; age?: number };
type Rated = StoryPlayer & { rating: number };
type Ranked<T> = (T & { player: StoryPlayer })[];

export type YearStory = {
  year: number;
  totals: YearTotals;
  /** The year before, to compare with (left out by a story made before it was added) */
  lastYear?: YearTotals & { year: number; medianMatches: number; meanMatches: number; matchCounts: number[] };
  /** The longest matches by points (both sides U13+), longest first: before the summer (sets to 21), and after it (sets to 15, from July 1st) */
  longestMatches: LongMatch[];
  longestMatches15: LongMatch[];
  /** The best of last year's combined rankings (men, women) who played no match this year: their rank then, and their ratings then by discipline */
  missing: Record<"men" | "women", Ranked<{ rank: number; ratings: Partial<Record<Pool, number>> }>>;
  /** The week (from Monday) with the most matches, and what was played in it, most matches first */
  busiestWeek: { from: string; matches: number; events: { name: string; kind: "tournament" | "league"; matches: number }[] };
  /** `weeks`: the first's rating week by week through the year (from the last week of the year before) */
  improved: { pool: Pool; seniors: Ranked<{ before: number; after: number; weeks?: number[] }>; juniors: Ranked<{ before: number; after: number; weeks?: number[] }> }[];
  medianGain: number;
  /** Each count's top 5, seniors and juniors (a story made before the other counts were added has only matches, tournaments, days and opponents) */
  busiest: Record<"seniors" | "juniors", Record<"matches" | "tournaments" | "days" | "opponents", Ranked<{ value: number }>> & Partial<Record<YearMetric, Ranked<{ value: number }>>>>;
  /** The year before's leader of each count (their age then) */
  busiestLast?: Record<"seniors" | "juniors", Partial<Record<YearMetric, { player: StoryPlayer; value: number } | null>>>;
  /** Against the year before, [this year, the year before]: each discipline's matches, the players (by gender, juniors and seniors, the Norwegian clubs with a player), those back from the year before (of `lastPlayers`), and the share of matches won as an upset (under 25 %) */
  compare?: {
    pools: Record<Pool, [number, number]>;
    players: Record<"men" | "women" | "juniors" | "seniors" | "clubs", [number, number]>;
    returning: number;
    lastPlayers: number;
    upsetShare: [number, number];
  };
  /**
   * The active players, each [this year, the year before]: by age group (their age that year; "u11" under 11, "u13" 11–12
   * … "u19" 17–18, "19" 19–29, "30", "40", "50", "60" and older) and gender, the median and mean age, the youngest's
   * and oldest's ages, the women's share; and each region's players, women and juniors (by their club now), most players first
   */
  demographics?: {
    ages: { key: AgeGroup; men: [number, number]; women: [number, number] }[];
    median: [number, number];
    mean: [number, number];
    youngest: [number, number];
    oldest: [number, number];
    womenShare: [number, number];
    regions: { name: string; players: [number, number]; women: [number, number]; juniors: [number, number] }[];
  };
  /** The tournaments (by their name without the year) and clubs with the most players more than the year before, top 5 */
  growth?: Record<"tournaments" | "clubs", { name: string; players: number; before: number }[]>;
  /** Every player's counts this year and the year before, for the personal story's ranks; never served by /api/year */
  everyone?: YearEveryone;
  medianMatches: number;
  /** Matches per player, on average */
  meanMatches: number;
  /** Matches per player, as percentiles (the 0th to the 100th) */
  matchCounts: number[];
  newcomers: { pool: Pool; list: Ranked<{ rating: number }> }[];
  /** The number one week by week: each reign in order (the last is the number one now), the lead now over no. 2; mixed doubles twice, for men and for women (`gender`), as the site ranks it */
  numberOne: { pool: Pool; gender?: "men" | "women"; reigns: Ranked<{ weeks: number }>; lead: number; runnerUp: StoryPlayer }[];
  /** Wins in a row among the year's matches in a discipline; `active`: still unbeaten at the year's end */
  streaks: Ranked<{ pool: Pool; wins: number; active?: boolean; endedBy?: StreakEnd }>;
  upsets: Upset[];
  seniorUpsets: Upset[];
  favourites: { won: number; events: number; expected: number };
  luck: {
    luckiest: Draw[];
    unluckiest: Draw[];
    luckiestYear: Ranked<{ luck: number; draws: number }>;
    unluckiestYear: Ranked<{ luck: number; draws: number }>;
    /** The unluckiest draws that still won the event */
    beat: Draw[];
  };
  hardest: { chance: number; players: Rated[]; tournament: string; className: string; pool: Pool; entries: number }[];
  /**
   * The strongest fields (events with 8+ entries, by their top 8's average rating; a pair's rating is the two's average),
   * top 4 per group and discipline: a senior class ("E", "X", "A"–"D"), "U19" or "local" (not NM or UBM, not ranking)
   */
  fields: ({ key: string } & Record<Pool, { tournament: string; className: string; rating: number; entries: number }[]>)[];
  tournaments: {
    biggest: { name: string; players: number; matches: number }[];
    upsets: { name: string; upsets: number; share: number }[];
    threeSetters: { name: string; share: number }[];
  };
  pairs: { pool: Pool; list: { players: StoryPlayer[]; wins: number; losses: number }[] }[];
  rivalries: Record<"most" | "mostSingles" | "closest", Rivalry[]>;
  clubs: Record<"busiest" | "players" | "newcomers", { name: string; value: number }[]> & { improved: { name: string; value: number; players: number }[] };
  regions: {
    /** `clubs`: its three strongest clubs */
    strongest: { name: string; rating: number; before: number; rankBefore: number; clubs: string[] }[];
    performance: { name: string; gain: number; players: number; matchesEach: number; newcomers: number }[];
  };
};

export type AgeGroup = "u11" | "u13" | "u15" | "u17" | "u19" | "19" | "30" | "40" | "50" | "60";

/** A player's counts in a year, as the leaderboards list them */
export const YEAR_METRICS = ["matches", "wins", "sets", "setsWon", "pointsWon", "tournaments", "days", "opponents", "threeSetters", "comebacks"] as const;
export type YearMetric = (typeof YEAR_METRICS)[number];
/** Every player's counts: `metrics` names the values after the gender ("M", "K" or null) in each player's row */
export type YearEveryone = { metrics: string[]; now: Record<string, (string | number | null)[]>; last: Record<string, (string | number | null)[]> };

/** A year's numbers; `pointsPerMatch` of the matches with a score, `gone`: played the year before, not this one */
export type YearTotals = { matches: number; tournamentMatches: number; teamMatches: number; tournaments: number; players: number; newcomers: number; sets: number; points: number; threeSetShare: number; pointsPerMatch?: number; gone: number };

/** A long match: `score` and `won` from `side`'s view */
export type LongMatch = { score: string; points: number; event: string; pool: Pool; day: string; won: boolean; side: StoryPlayer[]; opponents: StoryPlayer[] };
export type Upset ={ chance: number; pool: Pool; winners: Rated[]; losers: Rated[]; score: string; event: string; day: string };
/** The match that ended a winning streak: who won it (null when one of them is under U13), when, the score and where */
export type StreakEnd = { by: StoryPlayer[] | null; day: string; score: string; event: string };
export type Draw = { players: StoryPlayer[]; luck: number; tournament: string; event: string };
/** Two players' meetings: wins and points from the first player's side */
export type Rivalry = { players: StoryPlayer[]; wins: number[]; points: number[]; meetings: number; singles?: number };
