"use client";

// A combined ranking's table (singles, doubles and mixed doubles together), with a search for player or club, in rank
// order, by matches played (a click on the Matches header, and again to go back) or by the score change since last week
// (a click on its header: the biggest gain first, again: the biggest loss first, again: back), as the rankings table.
// Rows come as compact arrays: [id, name, club, rank, score, matches in the three disciplines, [rank, rating] in each of
// `pools` (rank null: an inactive rating; null: none counted), rank last week, score change since last week, 1 for a
// junior (U19)]. With the "U19 only" switch on (U19Filter), only the juniors, with their overall rank. `clubs`:
// the clubs in the table with a page, short name → [slug, logo]. A discipline's rating links to the player's page on
// that discipline.
import { useMemo, useState } from "react";
import LogoImage from "@/components/clubs/LogoImage";
import PoolName from "@/components/format/PoolName";
import RankMovement, { WeekChange } from "@/components/rankings/RankMovement";
import { useU19Only } from "@/components/rankings/U19Filter";
import ChangeSortButton, { type ChangeOrder, nextChangeOrder } from "@/components/ui/ChangeSortButton";
import Link from "@/components/ui/Link";
import SearchField from "@/components/ui/SearchField";
import SortButton from "@/components/ui/SortButton";
import { ROW, STICKY_HEAD } from "@/components/ui/styles";
import { useGrowingList } from "@/components/ui/useGrowingList";
import { useI18n } from "@/messages/client";
import type { ClubLink, Pool } from "@/types";
import { EMPTY } from "@/utils/format";
import { clubHref, playerHref } from "@/utils/hrefs";
import { sortByChange, sortByDesc } from "@/utils/sort";

export type CombinedRow = [number, string, string | null, number, number, number, ([number | null, number] | null)[], number | null, (number | null)?, (1 | 0)?];

export default function CombinedTable({
  pools,
  rows,
  clubs,
  summary,
  bornFrom = null,
}: {
  pools: Pool[];
  rows: CombinedRow[];
  clubs: Record<string, ClubLink>;
  summary: string;
  /** The juniors' first birth year, for the summary while only they are shown */
  bornFrom?: number | null;
}) {
  const { num, signed, t } = useI18n();
  const [query, setQuery] = useState("");
  const [byMatches, setByMatches] = useState(false);
  const [byChange, setByChange] = useState<ChangeOrder>(null);
  const terms = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const search = useMemo(() => rows.map(([, name, club]) => `${name} ${club ?? ""}`.toLowerCase()), [rows]);
  const u19Only = useU19Only();
  const listed = u19Only ? rows.filter((row) => row[9]) : rows;
  const found = terms.length ? rows.filter((row, i) => (!u19Only || row[9]) && terms.every((t) => search[i].includes(t))) : listed;
  // Most matches first; equal ones keep their rank order (the rows' order)
  const shown = byMatches ? sortByDesc(found, (row) => row[5]) : byChange ? sortByChange(found, (row) => row[8], byChange) : found;
  // The first rows, and more as the end comes near
  const { limit, sentinel } = useGrowingList(shown.length, `${query}|${byMatches}|${byChange}|${u19Only}`);

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4 mb-4">
        <p className="text-gray-600" aria-live="polite">
          {terms.length
            ? t("rankings.table.found", { found: num(shown.length), total: num(listed.length) })
            : u19Only
              ? t("rankings.u19.summary", { count: num(listed.length), year: bornFrom ?? "" })
              : summary}
        </p>
        <SearchField label={t("rankings.table.search")} value={query} onChange={setQuery} />
      </div>

      <div className="bg-white overflow-x-clip">
        {/* clip, not auto: a scrolling box would keep the sticky header from sticking to the page (narrow screens hide the wide columns) */}
        <table className="w-full text-left" data-sorted={byMatches ? "matches" : byChange ? "change" : undefined}>
          <thead className={STICKY_HEAD}>
            <tr>
              <th scope="col" className="py-3 pl-2 sm:pl-4 pr-1.5 sm:pr-2 font-normal text-right w-10 sm:w-16" aria-sort={byMatches || byChange ? "none" : "ascending"}>{t("common.table.rank")}</th>
              <th scope="col" className="py-3 pr-2 sm:pr-4 font-normal w-11 sm:w-14"><span className="sr-only">{t("common.table.sinceLastWeek")}</span></th>
              <th scope="col" className="py-3 px-1.5 sm:px-4 font-normal">{t("common.table.player")}</th>
              <th scope="col" className="py-3 px-4 font-normal hidden sm:table-cell">{t("common.table.club")}</th>
              <th scope="col" className="py-3 pl-1.5 sm:pl-4 pr-1 sm:pr-1.5 font-normal text-right">{t("rankings.combined.score")}</th>
              <th scope="col" className="py-3 pr-2 sm:pr-4 font-normal w-11 sm:w-14" aria-sort={byChange === "gain" ? "descending" : byChange === "loss" ? "ascending" : "none"}>
                <ChangeSortButton order={byChange} onClick={() => { setByChange(nextChangeOrder(byChange)); setByMatches(false); }} />
              </th>
              {pools.map((pool) => (
                <th key={pool} scope="col" className="py-3 px-4 font-normal text-right hidden lg:table-cell"><PoolName pool={pool} /></th>
              ))}
              <th scope="col" className="py-3 px-4 font-normal text-right hidden md:table-cell" aria-sort={byMatches ? "descending" : "none"}>
                <SortButton active={byMatches} onClick={() => { setByMatches(!byMatches); setByChange(null); }} label={t("common.table.matches")} sortTitle={t("rankings.table.sortByMatches")} />
              </th>
            </tr>
          </thead>
          <tbody>
            {shown.slice(0, limit).map(([id, name, club, rank, score, matches, ratings, previous, change]) => {
              const entry = club ? clubs[club] : undefined;
              return (
                <tr key={id} className={`${ROW} hover:bg-gray-50 align-top`}>
                  <td className="py-3 pl-2 sm:pl-4 pr-1.5 sm:pr-2 text-right text-gray-600 tabular-nums">{rank}</td>
                  <td className="py-3 pr-2 sm:pr-4 text-sm"><RankMovement rank={rank} previous={previous} /></td>
                  <td className="py-3 px-1.5 sm:px-4 max-sm:[overflow-wrap:anywhere]">
                    <Link href={playerHref(id)} prefetch={false} className="link hover:text-blue-600">{name}</Link>
                    <span className="block text-sm text-gray-600 sm:hidden">{club}</span>
                  </td>
                  <td className="py-3 px-4 text-gray-700 hidden sm:table-cell">
                    {club &&
                      (entry ? (
                        <Link href={clubHref(entry[0])} prefetch={false} className="link-host inline-flex items-center gap-1.5 align-middle hover:text-blue-600">
                          {entry[1] && <LogoImage src={entry[1]} size={5} invert={entry[2]} lazy className="w-5 h-5" />}
                          <span className="link-group">{club}</span>
                        </Link>
                      ) : (
                        club
                      ))}
                  </td>
                  {/* The score right-aligned, the change since last week in its own column after it, so scores line up */}
                  <td className="py-3 pl-1.5 sm:pl-4 pr-1 sm:pr-1.5 text-right tabular-nums">{signed(score, 2, "")}</td>
                  <td className="py-3 pr-2 sm:pr-4 whitespace-nowrap"><WeekChange change={change} what="score" /></td>
                  {ratings.map((entry, i) => (
                    <td key={pools[i]} className="py-3 px-4 text-right tabular-nums hidden lg:table-cell">
                      {/* The rating counted links to the player's page on that discipline */}
                      {entry ? (
                        entry[0] === null ? (
                          <Link href={playerHref(id, pools[i])} prefetch={false} className="link inline-block text-gray-500 hover:text-blue-600" title={t("rankings.combined.inactiveTitle")}>
                            {entry[1]}
                            <span className="block text-sm">{t("rankings.combined.inactive")}</span>
                          </Link>
                        ) : (
                          <Link href={playerHref(id, pools[i])} prefetch={false} className="link inline-block hover:text-blue-600">
                            {entry[1]}
                            <span className="block text-sm text-gray-600">{t("common.rankValue", { rank: entry[0] })}</span>
                          </Link>
                        )
                      ) : (
                        <span className="text-gray-400" title={t("rankings.combined.notRanked")}>{EMPTY}</span>
                      )}
                    </td>
                  ))}
                  <td className="py-3 px-4 text-right text-gray-700 tabular-nums hidden md:table-cell">{num(matches)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {limit < shown.length && <div ref={sentinel} aria-hidden="true" />}
      </div>
      {terms.length > 0 && shown.length === 0 && <p className="text-gray-600 mt-4">{t("rankings.table.noneFound")}</p>}
    </>
  );
}
