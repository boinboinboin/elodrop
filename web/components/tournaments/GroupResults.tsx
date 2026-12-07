// A group's results (pipeline/draws/upcoming.mjs groupMatchesOf), in the tournament page's "By group" table under the
// group's rows, and under the table of an event that is one group: a quiet card with the group's standings (matches,
// sets and, from tablet width, points won and lost, from its matches; by the official places once it's played:
// groupStandings; before the first result the ratings, best first), the ones who went on to the knockout marked by a
// black bar on the left, and under them its matches, sliding open (GroupMatches: by themselves when linked to or
// holding the member's players), in the bracket's style
// (MatchSides: the winner in bold, the sets, an upset badge; before they're played each side's chance, without the
// bracket's bar, as a group has many), two columns of them from desktop width. Nothing without results to show
// (hasGroupResults: older exports, results only from badmintonportalen).
import Badge from "@/components/ui/Badge";
import { getI18n } from "@/messages/server";
import type { ClubEntry, TournamentEvent } from "@/types";
import { isSingles } from "@/utils/pools";
import { groupAnchor, groupStandings, hasGroupResults, upsetChance } from "@/utils/tournament";
import { MatchSides } from "./Bracket";
import EntryNames from "./EntryNames";
import GroupMatches from "./GroupMatches";

export default async function GroupResults({ event, group, clubs }: { event: TournamentEvent; group: TournamentEvent["groups"][number]; clubs: Record<string, ClubEntry> }) {
  const i18n = await getI18n();
  const { t, chance, num } = i18n;
  if (!hasGroupResults(event, group)) return null;
  const matches = group.matches!;
  const standings = groupStandings(event, group);
  const seedOf = new Map(event.seeds.map((entry, i) => [entry, i + 1]));
  const anyPlayed = matches.some((m) => m.winner > 0);
  const cell = "py-1.5 px-2 text-right tabular-nums whitespace-nowrap";
  return (
    <div className="bg-white border border-gray-200 text-sm">
      {/* The standings */}
      <div className="p-3">
        <table className="w-full text-left table-fixed">
          <caption className="sr-only">{t("tournaments.groups.standings", { number: group.number })}</caption>
          <thead>
            <tr className="text-xs text-gray-500">
              <th scope="col" className="w-7 pb-1 font-normal text-right pr-2">{t("tournaments.groups.place")}</th>
              <th scope="col" className="pb-1 font-normal">{t(isSingles(event.pool) ? "common.table.player" : "tournaments.table.pair")}</th>
              {anyPlayed ? (
                <>
                  <th scope="col" className="w-12 pb-1 px-2 font-normal text-right" title={t("tournaments.groups.matchesTitle")}>{t("tournaments.groups.matches")}</th>
                  <th scope="col" className="w-12 pb-1 px-2 font-normal text-right" title={t("tournaments.groups.setsTitle")}>{t("tournaments.groups.sets")}</th>
                  {/* Points: where there's room */}
                  <th scope="col" className="hidden sm:table-cell w-20 pb-1 px-2 font-normal text-right" title={t("tournaments.groups.pointsTitle")}>{t("tournaments.groups.points")}</th>
                </>
              ) : (
                // Before the first result: the ratings, best first
                <th scope="col" className="w-16 pb-1 px-2 font-normal text-right">{t("common.table.rating")}</th>
              )}
            </tr>
          </thead>
          <tbody>
            {standings.map((r, i) => (
              <tr key={r.entry} className="border-t border-gray-100 align-top">
                {/* Through to the knockout: a black bar on the left */}
                <td className={`py-1.5 pr-2 text-right tabular-nums text-gray-600 border-l-2 ${r.through ? "border-black" : "border-transparent"}`}>
                  {anyPlayed ? i + 1 : ""}
                  {r.through && <span className="sr-only"> {t("tournaments.groups.through")}</span>}
                </td>
                <td className="py-1.5 min-w-0">
                  <EntryNames e={event.entries[r.entry]} clubs={clubs} pool={event.pool} compact />
                </td>
                {anyPlayed ? (
                  <>
                    <td className={cell}>{`${r.won}–${r.lost}`}</td>
                    <td className={`${cell} text-gray-600`}>{`${r.setsWon}–${r.setsLost}`}</td>
                    <td className={`${cell} hidden sm:table-cell text-gray-600`}>{`${num(r.pointsWon)}–${num(r.pointsLost)}`}</td>
                  </>
                ) : (
                  <td className={cell}>{num(event.entries[r.entry].rating)}</td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {/* Its matches, sliding open under the standings; two columns from desktop width */}
      <GroupMatches
        summary={t("tournaments.groups.showMatches", { count: matches.length })}
        anchor={groupAnchor(group.number)}
        players={group.entries.flatMap((i) => event.entries[i].players.flatMap((p) => (p.id ? [p.id] : [])))}
      >
        <ul className="grid grid-cols-1 lg:grid-cols-2 gap-x-6">
          {matches.map((m) => {
            const upset = upsetChance(m);
            // Never played, the event over: both had withdrawn (it needs no result)
            const skipped = !m.winner && event.played;
            return (
              <li key={m.no} className="py-2 border-t border-gray-100">
                <div className="flex items-center justify-between gap-2 text-xs text-gray-500 mb-1">
                  <span>
                    {t("tournaments.bracket.matchNo", { no: m.no })}
                    {skipped && ` · ${t("tournaments.groups.notPlayed")}`}
                  </span>
                  {upset !== null && (
                    <span title={t("tournaments.bracket.upsetTitle", { chance: chance(upset) })}>
                      <Badge>{t("tournaments.bracket.upset")}</Badge>
                    </span>
                  )}
                </div>
                <MatchSides match={m} entries={m.sides} names={["", ""]} event={event} clubs={clubs} seedOf={seedOf} i18n={i18n} bar={false} />
              </li>
            );
          })}
        </ul>
      </GroupMatches>
    </div>
  );
}
