// Shapes of the files written by pipeline/site/export.mjs (see its header for the layout).
import type { PortableTextBlock } from "@portabletext/react";

export type Pool = "men" | "women" | "mensDoubles" | "womensDoubles" | "mixedDoubles";
export type Gender = "M" | "K";

export interface PlayerRef {
  /** null for a player without a page: not identified in a Profixio tournament (2008-2014) */
  id: number | null;
  name: string;
  rating: number;
  /** In a match: the club they played for at the time (missing in exports from before it was added) */
  club?: string | null;
}

/** A player's standing in one pool (ratings.json pools[pool][i]) */
export interface RatingEntry {
  rank: number | null;
  /** The rank at the end of last week (null: not ranked then; missing in older exports) */
  previousRank?: number | null;
  /** The rating gained or lost since the end of last week (null: started this week) */
  ratingChange?: number | null;
  id: number;
  rating: number;
  rd: number;
  start: number;
  peak: number;
  matches: number;
  wins: number;
  draws: number;
  losses: number;
  firstPlayed: string;
  firstWeek: string;
  name: string;
  lastPlayed: string;
  club: string | null;
  gender: Gender | null;
  genderInferred?: boolean;
  active: boolean;
  plusMinus: number;
}

/** A player in the junior rankings (junior/<pool>.json): from junior matches only, ranked players only */
export type JuniorEntry = Pick<RatingEntry, "rank" | "previousRank" | "ratingChange" | "id" | "name" | "club" | "gender" | "rating" | "rd" | "plusMinus" | "peak" | "matches" | "wins" | "draws" | "losses" | "firstPlayed" | "lastPlayed"> & {
  rank: number;
  birthYear: number;
};

/** A player in a combined ranking (rankings/combined-<men|women>.json, junior/combined-<...>.json) */
export interface CombinedEntry {
  rank: number;
  previousRank: number | null;
  id: number;
  name: string;
  club: string | null;
  gender: Gender;
  /** The average standard score in the three disciplines */
  score: number;
  /** The score gained or lost since the end of last week (null: not ranked then; missing in older exports) */
  scoreChange?: number | null;
  /** Matches played in the disciplines ranked in, together */
  matches: number;
  lastPlayed: string;
  /**
   * Singles, doubles and mixed doubles: the rank and rating in each; an inactive rating counted has rank null and the day
   * last played; null: no rating counted (a discipline counted as their weaker one)
   */
  pools: Partial<Record<Pool, { rank: number | null; rating: number; lastPlayed?: string } | null>>;
}

export interface SeasonRow {
  season: number;
  rating: number;
  club: string | null;
  rank: number | null;
  ranked: number | null;
}

/** Weekly history: values[i] is the value at the end of week i from `from` (a Monday) */
export interface History {
  from: string;
  ratings: (number | null)[];
  clubs: [number, string][];
  ranks?: (number | null)[];
  rankCounts?: number[];
  seasons?: SeasonRow[];
  /** The best rank, and the Monday of the first week it was reached, from 2015/16 (the warm-up seasons left out); missing when never ranked since, and in older exports */
  peakRank?: { rank: number; week: string };
}

export interface Match {
  day: string;
  event: string;
  key?: string;
  partner: PlayerRef | null;
  opponents: PlayerRef[];
  rating: number;
  change: number;
  /** Doubles: how far the rating was pulled towards the player's singles after the match (missing when none) */
  pull?: number;
  result: number;
  winChance: number;
  score: string;
  // Added for head to head
  pool?: Pool;
  poolLabel?: string;
  setsFor?: number | null;
  setsAgainst?: number | null;
  pointsFor?: number | null;
  pointsAgainst?: number | null;
  margin?: number | null;
}

/** A rival (pipeline/rating/rate.mjs): the opponent with the closest matches, over all disciplines, in singles or in doubles */
export interface Rival {
  /** With their club now */
  /** Players without a page are never rivals */
  opponent: Pick<PlayerRef, "name" | "club"> & { id: number };
  matches: number;
  wins: number;
  draws: number;
  losses: number;
  margin: number;
  lastPlayed: string;
  /** The meetings per discipline */
  pools: Partial<Record<Pool, number>>;
}

export interface MatchLog {
  /** The newest matches (all of them in exports before the split; see getPlayerMatches) */
  all: Match[];
  /** How many matches there are in all */
  count?: number;
  biggestWins: Match[];
  biggestLosses: Match[];
  biggestGains: Match[];
  biggestDrops: Match[];
}

export interface PlayerPool extends RatingEntry {
  label: string;
  history: History | null;
  matchLog: MatchLog | null;
}

export interface Player {
  id: number;
  name: string;
  club: string | null;
  /** From their profile on badmintonportalen (null: not shown there; missing in older exports) */
  birthYear?: number | null;
  /** Too young to be shown to search engines (15 or younger this year): the page asks them to leave it out */
  noindex?: true;
  /** The closest rivals over all disciplines (missing in exports from before they were) */
  rivals?: Rival[];
  /** The closest rivals in singles and in doubles (men's, women's and mixed together; missing in older exports) */
  singlesRivals?: Rival[];
  doublesRivals?: Rival[];
  /** The badges they have earned, newest first (pipeline/site/achievements.mjs; missing in older exports) */
  achievements?: Achievement[];
  /**
   * badmintonportalen tournament id → Cup2000 id, for the tournaments of their matches and badges that have a page
   * (missing in exports from before v1.27.1: meta.json's tournamentLinks then)
   */
  tournamentLinks?: Record<string, number>;
  /** In page order: the player's own gender's disciplines first */
  pools: Partial<Record<Pool, PlayerPool>>;
}

/** A badge a player earned (pipeline/site/achievements.mjs): `badge` is the rule's key, matched to the badge in Sanity */
export interface Achievement {
  badge: string;
  /** The day it was earned: a tournament's last day, or the upset's day */
  date: string;
  /** The tournament (badmintonportalen id and name) */
  tournamentId?: number | null;
  tournament?: string;
  /** The events won (triple, national champion) */
  events?: { className: string; pool: Pool }[];
  /** A national championship's year */
  year?: number;
  /** A milestone's number (562 matches; a win streak's length): its level comes from the badge's levels in the Studio */
  value?: number;
  /** The level a milestone's number reaches, by the badge's levels (set on the site, not in the data) */
  level?: number;
  /** A win streak's first and last match's days */
  from?: string;
  to?: string;
  /** A team match (its badmintonportalen match id) */
  matchId?: number;
  /** The upset's week (its Monday), discipline, event ("Bygdø Høsttreff 2026 (SEN B)", or a team match's "Home vs Away") and the winners' chance before it */
  week?: string;
  pool?: Pool;
  event?: string;
  winChance?: number;
}

/** A badge's text and art from Sanity (data/sanity.ts getBadges), in the page's language */
export interface Badge {
  id: string;
  /** The pipeline's rule that gives it (Achievement.badge); null: given by hand to `players` */
  key: string | null;
  title: string;
  description: string | null;
  /** How it's earned in general, for the badges page (null: use the description) */
  about: string | null;
  art: string | null;
  /** The art is inverted in the dark theme (only when set) */
  artInvert?: true;
  players: number[];
  /** On the achievements page (the Studio's toggle); players' pages show it either way */
  listed: boolean;
  /** A milestone's levels with their own title, description or art (null: the badge's), lowest first */
  levels: BadgeLevel[];
}

export interface BadgeLevel {
  level: number;
  title: string | null;
  description: string | null;
  art: string | null;
  artInvert?: true;
}

/** The badges page's numbers (achievements.json): per rule's key, how many players have earned it, out of `players` */
export interface AchievementStats {
  /** Every player with a rating */
  players: number;
  badges: Record<
    string,
    {
      /** Players with an award (a milestone: with a number, at any level) */
      players: number;
      awards: number;
      latest?: AchievementHolder[];
      /** A milestone: how many players have each number, [value, players], highest first */
      milestone?: boolean;
      values?: [number, number][];
      /** A milestone: the highest numbers */
      top?: AchievementHolder[];
    }
  >;
}

export type AchievementHolder = Achievement & { id: number; name: string; club: string | null };

export interface ClubTopPlayer {
  id: number;
  name: string;
  rating: number;
  gender: Gender | null;
}

export interface ClubStanding {
  rank: number;
  /** The rank at the end of last week (null: not ranked then; missing in older exports) */
  previousRank?: number | null;
  /** The strength gained or lost since the end of last week */
  strengthChange?: number | null;
  club: string;
  strength: number;
  players: number;
  top: ClubTopPlayer[][];
}

export interface CombinedClubStanding {
  rank: number;
  previousRank?: number | null;
  club: string;
  score: number;
  /** The score gained or lost since the end of last week (null: not listed then; missing in older exports) */
  scoreChange?: number | null;
  players: number;
  pools: Partial<Record<Pool, { rank: number; strength: number; players: number }>>;
}

export interface ClubStrengthRule {
  slots: number;
  pairs?: "doubles" | "mixed" | null;
  weights: number[];
}

export interface ClubsFile {
  generatedAt: string;
  clubs: Record<Pool, ClubStanding[]> & { combined: CombinedClubStanding[] };
  clubStrength: Record<Pool, ClubStrengthRule>;
}

export interface ClubHistoryPool {
  from: string;
  strength: (number | null)[];
  rank: (number | null)[];
  clubs: (number | null)[];
  seasons?: { season: number; strength: number | null; rank: number | null; clubs: number | null }[];
  /** The players or pairs counted, as periods [week index, [[id], [id, id], ...]] (best first) */
  top?: [number, number[][]][];
}

export interface ClubHistory {
  /** Names of the players counted (in `top`), by id */
  players: Record<string, string>;
  pools: Partial<Record<Pool | "combined", ClubHistoryPool>>;
}

export interface Meta {
  /** When the ratings were calculated */
  generatedAt: string;
  /** When the pipeline finished building the site's data (missing in exports from before it was added) */
  updatedAt?: string;
  pools: Record<Pool, string>;
  eliteserien: { current: string | null; seasons: string[] };
  tournamentLinks: Record<string, number>;
  players: number;
  /** The matches rated, in every discipline (missing in exports from before it was added) */
  matches?: number;
  /** The seasons with rated matches, from the first (2009/10) to the current one (missing in older exports) */
  seasons?: number;
}

export interface UpsetPlayer extends PlayerRef {
  change?: number;
  club: string | null;
}

export interface Upset {
  day: string;
  pool: Pool;
  poolLabel?: string;
  event: string;
  key?: string;
  /** The tournament's page (its Cup2000 id), when it has one (missing in older exports) */
  cup2000Id?: number;
  winChance: number;
  winners: UpsetPlayer[];
  losers: UpsetPlayer[];
  score: string;
}

export interface UpsetWeek {
  week: string;
  matches: Upset[];
}

// ---- Team matches (pipeline/site/team-matches.mjs) ----

/** A player in a team match: rating before the match and its change (missing when the match wasn't rated) */
export interface TeamMatchPlayer {
  id: number;
  name: string;
  rating?: number;
  change?: number;
}

/** One match in a team match; side 1 is the home team */
export interface TeamMatchGame {
  /** As in the data: "1. HS", "2. MD" */
  game: string;
  pool: Pool | null;
  side1: TeamMatchPlayer[];
  side2: TeamMatchPlayer[];
  /** 1 home, 2 away, 0 not played or a draw (with a score: 1-1 in sets, in leagues that play two sets) */
  winner: 0 | 1 | 2;
  /** "21/12,18/21,21/15" */
  score: string | null;
  walkover: boolean;
  /** The home side's chance of winning, from the ratings right before (null: no chance, a side not known
   * or a player without a rating there yet); also for a match not played (a walkover, no result) */
  winChance: number | null;
  /** Whether it was rated (false: not played, its chance only; missing in older data) */
  rated?: boolean;
  upset: boolean;
}

export interface TeamMatchSummary {
  matchId: number;
  day: string;
  /** "2025-11-15T12:00" */
  time: string;
  season: number;
  ageGroup: string;
  region: string;
  division: string;
  group: string;
  /** Team names ("Sandefjord 2") and their clubs ("Sandefjord"; null for combined teams) */
  home: string;
  away: string;
  homeClub: string | null;
  awayClub: string | null;
  score: [number, number];
  /** 1 home, 2 away, 0 draw */
  winner: 0 | 1 | 2;
  /** The home team's chances with the lineups played (null: no rated match) */
  winChance: { win: number; draw: number; loss: number } | null;
  upset: boolean;
  /** How many of its matches were upsets */
  upsets: number;
  /** Its division's address in the season (/team-matches/<season>/<slug>) */
  divisionSlug: string;
  /** The hall (badmintonportalen's free text) and the club arranging it when not the home team; missing in older data */
  venue?: string | null;
  organiser?: string | null;
}

export interface TeamMatch extends TeamMatchSummary {
  week: string;
  games: TeamMatchGame[];
  /** The golden set (a play-off tie at 4-4): not rated; its players' ratings before it and the home side's
   * chance of winning the set (null: a player without a rating there yet; missing in older data) */
  goldenSet: { pool: Pool | null; side1: TeamMatchPlayer[]; side2: TeamMatchPlayer[]; winner: 1 | 2; score: string; winChance?: number | null } | null;
}

export interface TeamMatchWeek {
  week: string;
  season: number;
  ties: TeamMatchSummary[];
}

/** A group's power ranking (pipeline/site/team-matches.mjs): its teams by the best lineup of the players who played for them that season */
export interface TeamPowerRanking {
  /** The ratings are from the end of this day's week: the group's last team match */
  ratingsDay: string;
  /** Matches in a team match */
  matches: number;
  teams: {
    rank: number;
    team: string;
    club: string | null;
    /** Expected matches won per team match against the group's other teams, and the chances of winning and drawing one */
    expected: number;
    win: number;
    draw: number;
    /** Players who played for the team that season */
    players: number;
    /** Matches actually won per team match in the group, and its team matches played (null: none) */
    actual: { matches: number; ties: number } | null;
  }[];
}

/**
 * A team in a group's official standings (badmintonportalen's, pipeline/fetch/fetch-league.mjs). A knockout
 * playoff (Eliteserien's) has only the places: no numbers.
 */
export interface TeamStandingsRow {
  place: number;
  team: string;
  club: string | null;
  played?: number;
  won?: number;
  drawn?: number;
  lost?: number;
  /** Matches, sets and points won and lost */
  matches?: [number, number];
  sets?: [number, number];
  rallies?: [number, number];
  /** Table points (Eliteserien: 4-0, 3-1 or 2-2 per team match; a playoff's: by place) */
  points?: number;
  /** A dashed line under it: the places going through to the playoffs, or a split into top and bottom groups */
  line?: true;
}

/** One division (or series) in a season: its groups, each with its team matches in order, its official standings and its power ranking */
export interface TeamDivision {
  season: number;
  slug: string;
  ageGroup: string;
  region: string;
  division: string;
  /** standings: missing in data from before they were fetched, null before the group's first team match */
  groups: { group: string; standings?: TeamStandingsRow[] | null; power: TeamPowerRanking | null; ties: TeamMatchSummary[] }[];
}

/** A division in the index: its address and how many groups, teams and team matches it has */
export interface TeamDivisionEntry {
  slug: string;
  ageGroup: string;
  region: string;
  division: string;
  groups: number;
  teams: number;
  ties: number;
}

export interface TeamMatchesWeekEntry {
  week: string;
  from: string;
  to: string;
  ties: number;
}

export interface TeamMatchesIndex {
  generatedAt: string;
  /**
   * Newest first, each with its divisions (Eliteserien first, then by level, juniors after; missing in data from before
   * them) and its weeks in order: the Monday, the first and last day played and the number of team matches. `weeks` has
   * all of them; `seniorWeeks` and `juniorWeeks` the weeks with senior or junior team matches, with their days and
   * number (missing in data from before they were apart)
   */
  seasons: { season: number; divisions?: TeamDivisionEntry[]; weeks: TeamMatchesWeekEntry[]; seniorWeeks?: TeamMatchesWeekEntry[]; juniorWeeks?: TeamMatchesWeekEntry[] }[];
  latest: TeamMatchWeek | null;
}

// ---- Eliteserien: the season so far and its forecast (pipeline/eliteserien/eliteserien-forecast.mjs) ----

/** The chances of an outcome: the title, the top 4 (the play-offs for the title), 7th (the qualification) or 8th (relegated) */
export type EliteserienOutcome = "champion" | "top4" | "qualification" | "relegated";

export interface EliteserienTableRow {
  place: number;
  team: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  matches: [number, number];
  sets: [number, number];
  rallies: [number, number];
  points: number;
  /** Expected points after the regular season */
  expectedPoints: number;
  /** Chance of each place, 1st to 8th, after the regular season and after the play-offs */
  regularPlaces: number[];
  finalPlaces: number[];
  top4: number;
  final: number;
  champion: number;
  qualification: number;
  relegated: number;
}

export interface EliteserienOdds {
  win: number;
  draw: number;
  loss: number;
  /** Matches the home team is expected to win, of 8, and its expected table points */
  expected: number;
  points: number;
}

/** One team's stake in a tie: the outcome whose chance changes most, with a win, a draw (not in the play-offs) and a loss */
export interface EliteserienStake {
  outcome: EliteserienOutcome;
  win: number;
  draw: number | null;
  loss: number;
}

export type EliteserienStage = "semi1" | "semi2" | "final" | "third";

export interface EliteserienForecast {
  sims: number;
  rounds: { name: string; from: string; to: string; ties: number; played: number }[];
  lastDay: string | null;
  lastRound: string | null;
  regular: { played: number; total: number };
  /** The real table so far, with the forecast */
  table: EliteserienTableRow[];
  next: {
    day: string;
    round: string | null;
    ties: { matchId: number; time: string; home: string; away: string; stage: EliteserienStage | null; bracket: string | null; odds: EliteserienOdds; stakes: { home: EliteserienStake | null; away: EliteserienStake | null } }[];
  } | null;
  /** The ties after the next day (badmintonportalen's schedule), with their chances */
  later: { matchId: number; time: string; round: string | null; home: string; away: string; stage: EliteserienStage | null; bracket: string | null; odds: Omit<EliteserienOdds, "points"> }[];
  /** 1–4 and 5–8: each seed's most likely teams, and the ties (teams null until known) */
  playoffs: {
    name: "1-4" | "5-8";
    seeds: { seed: number; teams: { team: string; chance: number }[] }[];
    ties: { stage: EliteserienStage; matchId: number; time: string; home: string | null; away: string | null; score: [number, number] | null; winner: string | null; odds: { win: number; loss: number } | null }[];
  }[];
  /** Newest day first */
  results: {
    day: string;
    round: string | null;
    ties: { matchId: number; time: string; group: string; home: string; away: string; score: [number, number]; winner: 0 | 1 | 2; goldenSet: boolean; before: EliteserienOdds | null; upset: boolean }[];
  }[];
  players: { id: number; name: string; team: string; games: number; won: number; expected: number; diff: number }[];
  upsets: { matchId: number; day: string; game: string; discipline: string; team: string; opponent: string; winners: { id: number; name: string }[]; losers: { id: number; name: string }[]; chance: number; score: string }[];
}

/** A snapshot of the forecast after a tie played (its match id; "preseason" before the first) */
export interface EliteserienSnapshot {
  key: string;
  /** The tie's day, its round, how many ties had been played, and the tie */
  day: string | null;
  round: string | null;
  played: number;
  tie: { home: string; away: string; score: [number, number] } | null;
  teams: Record<string, { champion: number; top4: number; qualification: number; relegated: number; expectedPoints: number }>;
}

/** A player's regular-season matches for the team, and whether they may play in the play-offs */
export interface EliteserienEligibility {
  played: number;
  status: "eligible" | "mustPlay" | "ineligible";
}

// ---- Tournament draws (pipeline/draws/upcoming.mjs) ----

export interface Chances {
  wins: number;
  groupWin: number;
  knockout: number;
  win: number;
  groupRank: number | null;
  progress: number;
  place: number | null;
}

export interface Luck {
  wins: number;
  groupWin: number;
  knockout: number;
  win: number;
  progress: number;
  place?: number;
  score: number;
  draw?: number;
  withdrawals?: number;
}

export interface EntryPlayer {
  id: number | null;
  name: string;
  club: string | null;
  matchedBy: string | null;
  rating: number;
  rank: number | null;
  estimated: boolean;
}

export interface Entry {
  players: EntryPlayer[];
  rating: number;
  /** Official ranking points for the seeding (a pair: the sum); null without (or no list) */
  points?: number | null;
  group: number | null;
  actual: Chances;
  fair: Chances;
  luck: Luck | null;
  result: Chances | null;
  after: Chances | null;
  fairAfter: Chances | null;
  withdrew: boolean;
}

export interface TournamentEvent {
  className: string;
  discipline: string;
  pool: Pool;
  poolLabel?: string;
  title: string;
  /** The seeds (entry indices), best first */
  seeds: number[];
  /** What the seeds are by: the official ranking points, or (without a list) the ratings */
  seededBy?: "ranking" | "rating";
  /** Each group: its entries, their average rating and (missing in older exports) its matches with their results so far */
  groups: { name: string; number: number; entries: number[]; rating: number; matches?: GroupMatch[] }[];
  knockout: boolean;
  stages: { title: string; main: boolean; places: [number, number] | null }[];
  maxRounds: number;
  singleGroup: boolean;
  noLuck?: boolean;
  placement: boolean;
  advance: { ranks: number[]; best: number[] };
  played: boolean;
  /** The tournament has ended, but the event has no results yet, on Cup2000 nor badmintonportalen (missing in older data) */
  resultsMissing?: boolean;
  /**
   * The main knockout's final once the event is played (missing in older exports; null without one): the winner's and
   * the runner-up's entry indices, and each set's points from the winner's side, or a walkover
   */
  final?: { winner: number; runnerUp: number; walkover: boolean; sets: [number, number][] } | null;
  /** Played: the rating each of the winner's players gained or lost in the tournament's week (null: no rating before) */
  winnerRatingChange?: (number | null)[] | null;
  /** The knockout stages' matches, the main stage first (missing without a knockout, and in older exports) */
  bracket?: BracketStage[];
  entries: Entry[];
  unknownPlaceholders: string[];
}

/**
 * A side of a bracket match (pipeline/draws/upcoming.mjs bracketOf): the entry where the draw names it, else where it comes
 * from (a group place, by the group's number; the best of a place over the groups; the winner or loser of a match, by
 * its number); null a bye
 */
export type BracketSide =
  | { entry: number }
  | { group: number; rank: number }
  | { bestOfRank: number }
  | { winnerOf: string }
  | { loserOf: string }
  | null;

export interface BracketMatch {
  /** Cup2000's match number */
  no: string;
  /** 0 the final, 1 the semi-finals and so on; null outside the stage's tree (a play-off for third, `third`) */
  round: number | null;
  third?: boolean;
  sides: [BracketSide, BracketSide];
  /** The match each side comes from (its winner), also once the side names the player; null for one that starts here */
  from: [string | null, string | null];
  /** 1 or 2; 0 not played yet */
  winner: 0 | 1 | 2;
  /** Each set's points, side 1's first (none for a walkover or before it's played) */
  sets: [number, number][];
  walkover: boolean;
  /** Side 1's chance from the ratings, when both entries are known (null otherwise) */
  chance: number | null;
}

/** A group match (pipeline/draws/upcoming.mjs groupMatchesOf), in Cup2000's order: both entries, and its result as a bracket match's */
export interface GroupMatch extends Pick<BracketMatch, "no" | "winner" | "sets" | "walkover" | "chance"> {
  /** The two entries (indices into the event's entries) */
  sides: [number, number];
}

/** A knockout stage: its matches from the final down, in draw order (a match before its feeders, side 1's first) */
export interface BracketStage {
  title: string;
  main: boolean;
  /** The places it decides ("5–8 plassen"), or null */
  places: [number, number] | null;
  matches: BracketMatch[];
}

export interface LuckSums {
  n: number;
  xx: number;
  xy: number;
  yy: number;
}

export interface Evaluation {
  events: number;
  winners: number;
  favouritesWon: number;
  favouritesExpected: number;
  winnerChance: number;
  logLoss: number;
  luck: { rounds: LuckSums; places: LuckSums };
}

export interface Tournament {
  cup2000Id: number;
  portalenId: number | null;
  name: string;
  /** Why it wasn't played: a reason code (utils/tournament.ts cancelledReason), or English text in older exports; null when played */
  cancelled: string | null;
  startDate: string | null;
  endDate: string | null;
  /** The registration deadline, and the ranking list version the seeding is from */
  deadline?: string | null;
  rankingVersion?: string | null;
  /** The organiser in Cup2000's list ("Haugerud IF-Badminton"); missing in older data */
  organiser?: string | null;
  fetchedAt: string;
  runs: number;
  events: TournamentEvent[];
  evaluation: Evaluation;
  unmatched: string[];
}

export interface TournamentSummary extends Omit<Tournament, "events" | "unmatched"> {
  events: number;
  /** Entries across the events (a pair is one, a player in three events three) */
  entries: number;
  /** The players in the tournament, each once (missing in data from before it was added) */
  participants?: number;
  played: number;
  /** Events still without results after the tournament ended (missing in older data) */
  missing?: number;
}

/**
 * Who is drawn in a tournament not over yet (pipeline/site/export.mjs tournaments/drawn.json), for the Following card: the
 * tournaments' [name, first day, last day], and by player id each event they're in, [Cup2000 id, class, discipline,
 * chance of winning it]
 */
export interface DrawnFile {
  generatedAt: string;
  tournaments: Record<string, [string, string, string]>;
  /** Each event: [Cup2000 id, class, discipline, chance of winning, their group's number (null: none; missing in older files), how many groups] */
  players: Record<string, [number, string, Pool, number, (number | null)?, number?][]>;
}

/** A club's next team match (pipeline/site/team-matches.mjs team-matches/clubs.json); `time` a day, or a day and a time */
export interface ClubFixture {
  matchId: number;
  time: string;
  home: string;
  away: string;
  division: string;
  /** Its division's page this season, null before the division has a team match played */
  divisionSlug: string | null;
}

/** One of a club's last team matches */
export interface ClubResult {
  matchId: number;
  day: string;
  home: string;
  away: string;
  division: string;
  divisionSlug: string;
  score: [number, number];
  /** 1 home, 2 away, 0 a draw */
  winner: 0 | 1 | 2;
  upset: boolean;
}

/** Each club's next fixtures and last results this season, by the club's name, for the Following card */
export interface ClubTeamMatchesFile {
  generatedAt: string;
  season: number;
  clubs: Record<string, { fixtures: ClubFixture[]; results: ClubResult[] }>;
}

export interface TournamentsIndex {
  generatedAt: string;
  /** The season (its first year) the evaluation sums: this season's tournaments only (missing in older exports) */
  season?: number;
  evaluation: Evaluation;
  tournaments: TournamentSummary[];
}

/** A club's content (CMS): short name, full name, region, website, NBF id, logo and home halls (the first is the default) */
export interface ClubEntry {
  title: string;
  slug: string;
  fullName: string | null;
  region: string | null;
  website: string | null;
  nbfClubId: number | null;
  logo: string | null;
  /** The logo is black on transparent: inverted in the dark theme (the Studio's "Invert in dark mode"; only when set) */
  logoInvert?: true;
}

/** A club for a table's rows, small for the page: its slug, logo and whether that's inverted in the dark theme (utils/clubs.ts clubLink) */
export type ClubLink = [slug: string, logo: string | null, invert?: true];

/** A hall (CMS, sanity/schemas/venue.ts): its name, the other spellings the results use, and its address */
export interface Venue {
  name: string;
  aliases: string[] | null;
  streetAddress: string | null;
  postalCode: string | null;
  town: string | null;
}

/** An image from Sanity: its address, size and the crop set in the Studio (utils/sanityImage.ts builds its URLs) */
export interface SanityImage {
  url: string;
  width: number;
  height: number;
  /** The fraction cut off each side, null: none */
  crop: { left: number; top: number; right: number; bottom: number } | null;
  alt?: string | null;
}

/** Rich text from Sanity (Portable Text): paragraphs, headings, lists and links, rendered by components/content/PortableBody.tsx */
export type RichText = PortableTextBlock[];

/** A page written in the Studio (sanity/schemas/page.ts; data/sanity.ts getPage), in the page's language or Norwegian */
export interface WrittenPage {
  /** The document's language: the English site shows the Norwegian page when it has no English one */
  lang: "nb" | "en";
  title: string;
  lead: string | null;
  description: string | null;
  /** When it was last published */
  updatedAt: string;
  content: PageBlock[];
}

/** A part of a written page's content: text, or a block between its paragraphs */
export type PageBlock =
  | (PortableTextBlock & { _type: "block" })
  | { _type: "faq"; _key: string; heading?: string | null; items?: { _key: string; question?: string | null; answer?: RichText | null }[] | null }
  | { _type: "figure"; _key: string; image?: SanityImage | null; caption?: string | null }
  | { _type: "person"; _key: string; name?: string | null; role?: string | null; photo?: SanityImage | null; text?: RichText | null; link?: string | null; linkLabel?: string | null }
  | { _type: "linkButton"; _key: string; label?: string | null; href?: string | null; style?: "primary" | "secondary" | null }
  | { _type: "note"; _key: string; tone?: "info" | "warning" | null; text?: RichText | null }
  | { _type: "stats"; _key: string; items?: string[] | null }
  | { _type: "contact"; _key: string; address?: string | null; label?: string | null; note?: string | null };

export * from "./head-to-head";

// The Eliteserien files are large and only read by their own pages, so they are typed loosely
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Loose = any;

/**
 * How the ratings predict against the official ranking (pipeline/tools/compare-ranking.mjs, weekly): in the games after
 * each season's official list between two players on it, how often each one's favourite won (percentages to a tenth)
 */
export interface RankingComparison {
  /** The first list's end date: the games are after it */
  from: string;
  games: number;
  /** The share won by the higher rated, and by the one with more official points */
  elo: number;
  official: number;
  /** The games they disagree on, and the share of those the higher rated won */
  disagree: { games: number; elo: number };
  /** The games between players with `minGames` or more rated games each before the list's date */
  established: { minGames: number; games: number; elo: number; official: number };
}
