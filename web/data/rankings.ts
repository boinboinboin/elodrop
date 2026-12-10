// The rankings per pool
import type { CombinedEntry, Gender, Pool, RatingEntry } from "@/types";
import { load } from "./load";

/**
 * Ranked (active) players in a pool, best first. With includeInactive, also players who haven't
 * played in the last 12 months (rank null), in rating order among the ranked ones. With a gender,
 * only players of that gender (mixed doubles ranks men and women separately).
 */
export async function getRankings(pool: Pool, includeInactive = false, gender: Gender | null = null): Promise<RatingEntry[]> {
  const active = (await load<{ players: RatingEntry[] }>(`rankings/${pool}.json`))?.players ?? [];
  let players = active;
  if (includeInactive) {
    const inactive = (await load<{ players: RatingEntry[] }>(`rankings/${pool}-inactive.json`))?.players ?? [];
    players = [...active, ...inactive].sort((a, b) => b.rating - a.rating);
  }
  return gender ? players.filter((p) => p.gender === gender) : players;
}

/** The first birth year of the juniors (U19) marked u19 in a pool's rankings (null in older exports) */
export async function getRankingsBornFrom(pool: Pool): Promise<number | null> {
  return (await load<{ bornFrom?: number | null }>(`rankings/${pool}.json`))?.bornFrom ?? null;
}

/**
 * A combined ranking, men's or women's: singles, doubles and mixed doubles together, best first; the juniors (U19, born
 * in `bornFrom` or later) marked u19
 */
export async function getCombinedRankings(gender: Gender): Promise<{ players: CombinedEntry[]; bornFrom: number | null }> {
  const data = await load<{ players: CombinedEntry[]; bornFrom?: number | null }>(`rankings/combined-${gender === "K" ? "women" : "men"}.json`);
  return { players: data?.players ?? [], bornFrom: data?.bornFrom ?? null };
}
