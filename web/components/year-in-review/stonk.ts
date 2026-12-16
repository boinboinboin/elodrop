// EloStonk's year for the year in review: read in the browser from the game's database (anon, as the leaderboards are;
// supabase/migrations/*_stonk_year.sql), not from the story's file, as the game's squads live only there. Managers are
// named by nickname only, as on the leaderboards. Each read gives null when there's nothing that year (or no database).
import type { SupabaseClient } from "@supabase/supabase-js";

/** The year's EloStonk for everyone: the top managers, the best single round, the best stocks, the most picked and captained */
export type StonkYear = {
  year: number;
  managers: { nickname: string; points: number; rounds: number; best: number; rank: number }[];
  /** How many managers played */
  count: number;
  bestRound: { nickname: string; points: number; round: string } | null;
  players: StonkStockRow[];
  picked: StonkStockRow | null;
  captained: StonkStockRow | null;
};
export type StonkStockRow = { player_id: number; name: string | null; points: number; matches: number; rounds: number; best: number; picks: number; captains: number; rank: number };

/** A member's own EloStonk year: their points and rank, their best round (and its rank), their best pick */
export type StonkSeason = {
  nickname: string;
  points: number;
  rank: number;
  of: number;
  rounds: number;
  best: { round: string; points: number; rank: number | null } | null;
  /** The player who earned them the most (the captain twice), over every round of the year */
  bestPick: { id: number; name: string; points: number; captained: number } | null;
};

/** Their player's year as a stock: points and rank among every player scored, best round, picks and captaincies */
export type StonkStock = StonkStockRow & { of: number; bestRound: { round: string; points: number } | null };

const range = (year: number) => [`${year}-01-01`, `${year}-12-31`] as const;
/** At most this long for the reads, so the story never waits on the game's database */
const TIMEOUT = 5000;

/** Gives null instead of an error or a slow answer */
export const atMost = <T>(promise: Promise<T | null>): Promise<T | null> =>
  Promise.race([promise.catch(() => null), new Promise<null>((resolve) => setTimeout(() => resolve(null), TIMEOUT))]);

export async function loadStonkYear(client: SupabaseClient, year: number): Promise<StonkYear | null> {
  const [from, to] = range(year);
  const fields = "player_id, name, points, matches, rounds, best, picks, captains, rank";
  const [managers, count, bestRound, players, picked, captained] = await Promise.all([
    client.from("stonk_year_table").select("nickname, points, rounds, best, rank").eq("year", year).order("rank").limit(5),
    client.from("stonk_year_table").select("nickname", { count: "exact", head: true }).eq("year", year),
    client.from("stonk_round_scores").select("nickname, points, round").gte("round", from).lte("round", to).order("points", { ascending: false }).limit(1).maybeSingle<StonkYear["bestRound"]>(),
    client.from("stonk_year_players").select(fields).eq("year", year).order("points", { ascending: false }).limit(5),
    client.from("stonk_year_players").select(fields).eq("year", year).gt("picks", 0).order("picks", { ascending: false }).limit(1).maybeSingle<StonkStockRow>(),
    client.from("stonk_year_players").select(fields).eq("year", year).gt("captains", 0).order("captains", { ascending: false }).limit(1).maybeSingle<StonkStockRow>(),
  ]);
  const list = (managers.data ?? []) as StonkYear["managers"];
  if (!list.length) return null;
  return { year, managers: list.map((m) => ({ ...m, points: +m.points, best: +m.best })), count: count.count ?? list.length, bestRound: bestRound.data ? { ...bestRound.data, points: +bestRound.data.points } : null, players: ((players.data ?? []) as StonkStockRow[]).map(numbers), picked: picked.data ? numbers(picked.data) : null, captained: captained.data ? numbers(captained.data) : null };
}

/** The database's numerics come as strings */
const numbers = (row: StonkStockRow): StonkStockRow => ({ ...row, points: +row.points, best: +row.best });

export async function loadStonkSeason(client: SupabaseClient, year: number, nickname: string): Promise<StonkSeason | null> {
  const [from, to] = range(year);
  const [own, count, scores, standings, squads] = await Promise.all([
    client.from("stonk_year_table").select("points, rounds, rank").eq("year", year).eq("nickname", nickname).maybeSingle<{ points: number; rounds: number; rank: number }>(),
    client.from("stonk_year_table").select("nickname", { count: "exact", head: true }).eq("year", year),
    client.from("stonk_round_scores").select("round, points").eq("nickname", nickname).gte("round", from).lte("round", to),
    client.from("stonk_standings").select("round, round_rank").eq("nickname", nickname).gte("round", from).lte("round", to),
    client.from("stonk_locked_squads").select("round, players, captain").eq("nickname", nickname).gte("round", from).lte("round", to),
  ]);
  if (!own.data) return null;
  const best = ((scores.data ?? []) as { round: string; points: number }[]).map((s) => ({ ...s, points: +s.points })).sort((a, b) => b.points - a.points)[0];
  const roundRank = ((standings.data ?? []) as { round: string; round_rank: number }[]).find((s) => s.round === best?.round)?.round_rank ?? null;

  // Their squads' players' points, the captain's twice
  const list = (squads.data ?? []) as { round: string; players: number[]; captain: number }[];
  const ids = [...new Set(list.flatMap((q) => q.players))];
  let bestPick: StonkSeason["bestPick"] = null;
  if (ids.length) {
    const [points, names] = await Promise.all([
      client.from("stonk_points").select("round, player_id, points").in("player_id", ids).gte("round", from).lte("round", to),
      client.from("stonk_players").select("player_id, name").in("player_id", ids),
    ]);
    const of = new Map(((points.data ?? []) as { round: string; player_id: number; points: number }[]).map((p) => [`${p.round}|${p.player_id}`, +p.points]));
    const earned = new Map<number, { points: number; captained: number }>();
    for (const q of list)
      for (const id of q.players) {
        const e = earned.get(id) ?? { points: 0, captained: 0 };
        e.points += (of.get(`${q.round}|${id}`) ?? 0) * (id === q.captain ? 2 : 1);
        if (id === q.captain) e.captained++;
        earned.set(id, e);
      }
    const [id, e] = [...earned].sort((a, b) => b[1].points - a[1].points)[0];
    const name = ((names.data ?? []) as { player_id: number; name: string }[]).find((n) => n.player_id === id)?.name;
    if (name && e.points > 0) bestPick = { id, name, points: Math.round(e.points * 10) / 10, captained: e.captained };
  }
  return { nickname, points: +own.data.points, rank: own.data.rank, of: count.count ?? own.data.rank, rounds: own.data.rounds, best: best ? { ...best, rank: roundRank } : null, bestPick };
}

export async function loadStonkStock(client: SupabaseClient, year: number, playerId: number): Promise<StonkStock | null> {
  const [from, to] = range(year);
  const [own, count, best] = await Promise.all([
    client.from("stonk_year_players").select("player_id, name, points, matches, rounds, best, picks, captains, rank").eq("year", year).eq("player_id", playerId).maybeSingle<StonkStockRow>(),
    client.from("stonk_year_players").select("player_id", { count: "exact", head: true }).eq("year", year),
    client.from("stonk_points").select("round, points").eq("player_id", playerId).gte("round", from).lte("round", to).gt("matches", 0).order("points", { ascending: false }).limit(1).maybeSingle<{ round: string; points: number }>(),
  ]);
  // Only a player who played in a round (the rest of the list is every pickable player, matches or not)
  if (!own.data || !own.data.matches) return null;
  return { ...numbers(own.data), of: count.count ?? own.data.rank, bestRound: best.data ? { round: best.data.round, points: +best.data.points } : null };
}
