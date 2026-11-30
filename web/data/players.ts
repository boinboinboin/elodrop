// Players: one file each, their full match lists, and the search index
import type { Match, Player, Pool } from "@/types";
import { load } from "./load";

/**
 * A player's file. A person with more than one id on badmintonportalen is one player
 * (pipeline/inputs/same-players.txt): their other ids' files only say which id they were merged into, and
 * that player is returned instead (`id` then differs from the one asked for: the page redirects).
 */
export async function getPlayer(id: number): Promise<Player | null> {
  const file = await load<Player | { id: number; mergedInto: number }>(`players/${id}.json`);
  if (file && "mergedInto" in file) return load<Player>(`players/${file.mergedInto}.json`);
  return file;
}

/**
 * A player's every match per pool, newest first (matches/<id>.json). A player file has only the
 * newest few; exports from before the split have them all there, so they're the fallback.
 */
export async function getPlayerMatches(player: Player): Promise<Partial<Record<Pool, Match[]>>> {
  const file = await load<{ pools: Partial<Record<Pool, Match[]>> }>(`matches/${player.id}.json`);
  if (file) return file.pools;
  return Object.fromEntries(Object.entries(player.pools).map(([pool, p]) => [pool, p?.matchLog?.all ?? []]));
}

/**
 * The search index (search-index.json), per player: [id, name, club, ranked, matches, the day of their last match,
 * 1 if too young to be shown to search engines (the last two missing in older data)]. app/api/search-index serves
 * the first three to the browser; the sitemap uses the last two
 */
export type SearchRow = [number, string, string | null, 0 | 1, number, (string | null)?, (0 | 1)?];
export const getSearchIndex = async () => (await load<{ players: SearchRow[] }>("search-index.json"))?.players ?? [];
