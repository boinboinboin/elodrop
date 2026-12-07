"use client";

// The front page's card for a signed-in user: their own player (the one they've said is them) and the players they
// follow, in a table of their singles, doubles and mixed ratings with the change since last week (FollowedTable), then
// a few of what's new with them (FollowedNews): their draws soon, their latest results, and the followed clubs' next and
// last team matches. Filled in the browser, so the front page stays the same for everyone; nothing for anyone not
// signed in or following no one. The players with the biggest change since last week first (in any discipline, up or
// down), all of them, in a box that scrolls down past about five rows; they're managed on the account page.
import type { PlayerSummary } from "@/app/api/players/[id]/summary/route";
import { useAccount } from "@/components/account/AccountProvider";
import { FollowedClubMatches, FollowedDraws, FollowedResults } from "@/components/account/FollowedNews";
import FollowedTable from "@/components/account/FollowedTable";
import { useFollowedClubs, useFollowedPlayers } from "@/components/account/useFollowed";
import HomeCard from "@/components/home/HomeCard";
import { useI18n } from "@/messages/client";
import { PALETTE } from "@/utils/chart";

/** A player's biggest change since last week, in any discipline, up or down (0 without one) */
const biggestChange = (p: PlayerSummary) => Math.max(0, ...p.pools.map((x) => Math.abs(x.change ?? 0)));

export default function FollowingCard() {
  const { t } = useI18n();
  const { status } = useAccount();
  const { players, me, meId } = useFollowedPlayers();
  const clubs = useFollowedClubs();

  if (status !== "ready" || (!players?.length && !clubs.length && meId === null)) return null;

  return (
    <div className="mb-4">
      <HomeCard href="/account#following" title={t("account.following.title")} description={t("account.following.description")} link={t("account.following.link")} colors={[PALETTE[5]]}>
        {players === null ? (
          <p className="text-gray-600">{t("common.loading")}</p>
        ) : (
          <>
            <FollowedTable
              players={[...players].sort((a, b) => biggestChange(b) - biggestChange(a) || a.name.localeCompare(b.name, "nb"))}
              me={me}
              boxClassName="max-h-80 overflow-y-auto"
            />
            {!players.length && <p className="mt-3 text-gray-600">{t("account.following.empty")}</p>}
            {/* A few of what's new: their draws soon, their latest results, the clubs' next and last team matches; side by
                side on a wide screen */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-x-8">
              <FollowedDraws players={players} me={me} limit={4} />
              <FollowedResults players={players} me={me} limit={4} />
              <FollowedClubMatches clubs={clubs} />
            </div>
          </>
        )}
      </HomeCard>
    </div>
  );
}
