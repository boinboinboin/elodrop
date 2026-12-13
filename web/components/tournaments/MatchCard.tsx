// A tournament match, in the bracket's style: the bracket's cards (Bracket), a group's matches (GroupResults: the sides
// alone) and the tournament's search (TournamentSearch). Given the page's text (i18n), so it renders on the server and in
// the browser alike.
import { SplitBar } from "@/components/head-to-head/SplitBar";
import Badge from "@/components/ui/Badge";
import type { I18n } from "@/messages/i18n";
import type { BracketMatch, ClubEntry, TournamentEvent } from "@/types";
import { upsetChance } from "@/utils/tournament";
import EntryNamesView from "./EntryNamesView";

type Clubs = Record<string, Pick<ClubEntry, "logo" | "logoInvert">>;
type Sides = {
  match: Pick<BracketMatch, "winner" | "sets" | "walkover" | "chance">;
  /** Each side's entry (an index into the event's entries), or null where the side isn't known yet */
  entries: (number | null)[];
  /** Each side's label where it has no entry (a group place, a match's winner, a bye) */
  names: string[];
  event: TournamentEvent;
  clubs: Clubs;
  seedOf: Map<number, number>;
  i18n: I18n;
};

/** A match's card: a heading (its number, or where it is in the tournament), an upset mark once one, and its sides */
export default function MatchCard({ heading, ...sides }: Sides & { heading: string }) {
  const { t, chance } = sides.i18n;
  // An upset: the winner's chance (null otherwise)
  const upset = upsetChance(sides.match);
  return (
    <div className="bg-white border border-gray-200 text-sm">
      <div className="flex items-center justify-between gap-2 px-3 pt-2 text-xs text-gray-500">
        <span>{heading}</span>
        {upset !== null && (
          <span title={t("tournaments.bracket.upsetTitle", { chance: chance(upset) })}>
            <Badge>{t("tournaments.bracket.upset")}</Badge>
          </span>
        )}
      </div>
      <MatchSides {...sides} className="px-3 pt-1 pb-2.5" />
    </div>
  );
}

/**
 * A match's two sides, one row each: the seed, the players (an entry) or where the side comes from (`names`), and once
 * played the sets, the winner in bold and the loser in grey (a walkover marked on the winner's row); before that, each
 * side's chance when both are known, with a bar under them unless `bar` is off.
 */
export function MatchSides({ match, entries, names, event, clubs, seedOf, i18n, bar = true, className = "" }: Sides & { bar?: boolean; className?: string }) {
  const { t, chance } = i18n;
  const played = match.winner > 0;
  // Not played yet, both known: each side's chance
  const chances = !played && match.chance !== null ? [match.chance, 1 - match.chance] : null;
  return (
    // grid-cols-1: a bare grid's column would grow to the names on one line instead of cutting them short
    <div className={`grid grid-cols-1 gap-1.5 ${className}`}>
      {entries.map((index, i) => {
        const won = match.winner === i + 1;
        const entry = index !== null ? event.entries[index] : null;
        const seed = index !== null ? seedOf.get(index) : undefined;
        return (
          <div key={i} className={`flex items-start gap-2 ${won ? "font-semibold" : played ? "text-gray-600" : ""}`}>
            <span className="w-4 shrink-0 font-mono text-xs leading-5 text-gray-500 font-normal" title={seed ? t("tournaments.entry.seed", { seed }) : undefined}>
              {seed ?? ""}
            </span>
            <span className="min-w-0 flex-1">
              {entry ? <EntryNamesView e={entry} clubs={clubs} pool={event.pool} compact i18n={i18n} /> : <span className="italic text-gray-500 font-normal">{names[i]}</span>}
            </span>
            <span className="shrink-0 flex gap-2 tabular-nums">
              {played && match.walkover
                ? won && <span title={t("tournaments.bracket.walkoverTitle")}>{t("tournaments.bracket.walkover")}</span>
                : played
                  ? match.sets.map((set, s) => (
                      <span key={s} className="w-5 text-right">
                        {set[i]}
                      </span>
                    ))
                  : chances && <span className="font-normal text-gray-600">{chance(chances[i])}</span>}
            </span>
          </div>
        );
      })}
      {bar && chances && (
        <SplitBar
          chance={chances[0]}
          className="mt-1"
          label={t("tournaments.bracket.chance", { first: names[0], firstChance: chance(chances[0]), secondChance: chance(chances[1]), second: names[1] })}
        />
      )}
    </div>
  );
}
