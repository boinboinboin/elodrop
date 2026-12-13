"use client";

// A tournament's search (the rankings' search field): a player's, a club's or a pair's matches over all its events. The
// field sits beside the page's views (TournamentSearchField); while it has words, the matches found take the view's
// place (TournamentSearchResults), event by event, each match in the bracket's style (MatchCard), groups' first and
// then the knockout's. The tournament's file is read in the browser at the first word, straight from the data bucket
// (loadDataFile: free), so the pages stay as they are, for everyone, and grow by nothing.
import { createContext, type ReactNode, useContext, useEffect, useMemo, useState } from "react";
import SearchField from "@/components/ui/SearchField";
import Link from "@/components/ui/Link";
import Section from "@/components/ui/Section";
import { useI18n } from "@/messages/client";
import type { ClubEntry, Tournament } from "@/types";
import { loadDataFile } from "@/utils/dataFile";
import { eventHref, eventTitle, searchTerms, searchTournament, seedNumbers } from "@/utils/tournament";
import EntryNamesView from "./EntryNamesView";
import MatchCard from "./MatchCard";

const Search = createContext<{ query: string; setQuery: (query: string) => void }>({ query: "", setQuery: () => {} });

/** Around the page: the search's words, shared by its field and its results */
export function TournamentSearchProvider({ children }: { children: ReactNode }) {
  const [query, setQuery] = useState("");
  const value = useMemo(() => ({ query, setQuery }), [query]);
  return <Search.Provider value={value}>{children}</Search.Provider>;
}

export function TournamentSearchField() {
  const { t } = useI18n();
  const { query, setQuery } = useContext(Search);
  return <SearchField label={t("tournaments.search.label")} value={query} onChange={setQuery} />;
}

/** The view (`children`), or while searching the matches found */
export function TournamentSearchResults({
  cup2000Id,
  clubs,
  children,
}: {
  cup2000Id: number;
  /** The tournament's clubs' logos, by name */
  clubs: Record<string, Pick<ClubEntry, "logo" | "logoInvert">>;
  children: ReactNode;
}) {
  const i18n = useI18n();
  const { t, plural, num } = i18n;
  const { query, setQuery } = useContext(Search);
  const terms = searchTerms(query);
  const searching = terms.length > 0;
  // The tournament's file, from the first word on (undefined: not asked for yet; null: it failed)
  const [tour, setTour] = useState<Tournament | null | undefined>(undefined);
  useEffect(() => {
    if (!searching || tour) return;
    let live = true;
    loadDataFile<Tournament>(`tournaments/${cup2000Id}.json`, `/api/tournaments/${cup2000Id}`).then((file) => live && setTour(file));
    return () => {
      live = false;
    };
  }, [searching, tour, cup2000Id]);
  if (!searching) return <>{children}</>;
  // A few hundred entries at most: searched again at each key
  const found = tour ? searchTournament(i18n, tour, terms) : [];
  const count = found.reduce((sum, f) => sum + f.matches.length, 0);
  const status =
    tour === undefined
      ? t("tournaments.search.loading")
      : tour === null
        ? t("tournaments.search.failed")
        : !found.length
          ? t("tournaments.search.none")
          : `${plural("tournaments.search.found", count, { count: num(count) })} ${plural("tournaments.search.inEvents", found.length)}`;

  return (
    <Section>
      <p className="text-gray-600 mb-6" aria-live="polite">
        {status}
      </p>
      {tour && (
        <div className="grid grid-cols-1 gap-10">
          {found.map(({ eventIndex, entries, matches }) => {
            const event = tour.events[eventIndex];
            const seedOf = seedNumbers(event);
            return (
              <section key={eventIndex} className="min-w-0">
                <h2 className="text-2xl mb-3">
                  {/* To the event's page, the search cleared so the page shows it */}
                  <Link href={eventHref(tour.cup2000Id, event)} scroll={false} replace onClick={() => setQuery("")} className="link hover:text-blue-600">
                    {eventTitle(i18n, event)}
                  </Link>
                </h2>
                {matches.length ? (
                  <ul className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {matches.map((m, i) => (
                      <li key={i} className="min-w-0">
                        <MatchCard heading={m.heading} match={m.match} entries={m.entries} names={m.names} event={event} clubs={clubs} seedOf={seedOf} i18n={i18n} />
                      </li>
                    ))}
                  </ul>
                ) : (
                  // Drawn, but no matches in the data yet (or none in older exports): who was found, and that
                  <ul className="grid grid-cols-1 gap-3">
                    {entries.map((entry) => (
                      <li key={entry} className="bg-white border border-gray-200 px-3 py-2 text-sm">
                        <EntryNamesView e={event.entries[entry]} clubs={clubs} pool={event.pool} i18n={i18n} />
                        <p className="mt-1 text-gray-500">{t("tournaments.search.noMatches")}</p>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            );
          })}
        </div>
      )}
    </Section>
  );
}
