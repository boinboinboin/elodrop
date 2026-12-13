// An entry's players with their club logos and ratings; ≈ marks a rating estimated for someone
// without one in this discipline. With `ratingBelow`, phones show each rating on its own line under
// the name and club (narrow boxes), wider screens beside the name. `changes`: each player's rating
// gained or lost (in the tournament's week), shown after their rating. `pool`: the event's discipline, which the
// players' pages open on. `compact`: the names and logos only, each name on one line (the club and the full name on
// hover), for a bracket's match. Given the page's text (i18n), so it renders on the server (EntryNames) and in the
// browser (the tournament's search) alike.
import LogoImage from "@/components/clubs/LogoImage";
import Link from "@/components/ui/Link";
import type { I18n } from "@/messages/i18n";
import type { ClubEntry, Entry, Pool } from "@/types";
import { toneClass } from "@/utils/format";
import { playerHref } from "@/utils/hrefs";

export type EntryNamesProps = {
  e: Pick<Entry, "players">;
  clubs: Record<string, Pick<ClubEntry, "logo" | "logoInvert">>;
  ratingBelow?: boolean;
  changes?: (number | null)[] | null;
  pool?: Pool;
  compact?: boolean;
};

export default function EntryNamesView({ e, clubs, ratingBelow = false, changes, pool, compact = false, i18n }: EntryNamesProps & { i18n: Pick<I18n, "signed" | "t"> }) {
  const { signed, t } = i18n;
  return (
    <>
      {e.players.map((p, i) => {
        const club = p.club ? clubs[p.club] : undefined;
        const rating = { text: `${p.estimated ? "≈" : ""}${Math.round(p.rating)}`, title: p.estimated ? t("tournaments.entry.estimated") : undefined };
        const change = changes?.[i];
        const changed = change != null && (
          <span className={`ml-1 ${toneClass(change)}`} title={t("tournaments.result.ratingChangeTitle")}>
            {signed(change, 0)}
          </span>
        );
        return (
          <span key={i}>
            {/* The rating is in the name's text, so a long name that wraps has it after its last word; the logo is
                centred on the first line */}
            <span className="flex gap-1.5">
              {club?.logo && (
                <span className="h-[1lh] flex items-center shrink-0" title={compact ? (p.club ?? undefined) : undefined}>
                  <LogoImage src={club.logo} size={4} invert={club.logoInvert} lazy className="w-4 h-4" />
                </span>
              )}
              {/* Compact: on one line, cut short with … where it's too long (the full name on hover) */}
              <span className={`min-w-0 ${compact ? "truncate" : ""}`} title={compact ? p.name : undefined}>
                {p.id ? <Link href={playerHref(p.id, pool)} className="link hover:text-blue-600">{p.name}</Link> : p.name}
                {!compact && (
                  <span className={`ml-1.5 text-sm text-gray-500 tabular-nums whitespace-nowrap ${ratingBelow ? "max-sm:hidden" : ""}`} title={rating.title}>
                    {rating.text}
                    {changed}
                  </span>
                )}
              </span>
            </span>
            {p.club && !compact && <span className={`block text-sm text-gray-600 ${club?.logo ? "pl-5.5" : ""}`}>{p.club}</span>}
            {ratingBelow && !compact && (
              <span className={`sm:hidden block text-sm text-gray-500 tabular-nums ${club?.logo ? "pl-5.5" : ""}`} title={rating.title}>{rating.text}{changed}</span>
            )}
          </span>
        );
      })}
    </>
  );
}
