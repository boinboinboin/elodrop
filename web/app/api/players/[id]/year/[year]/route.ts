// A member's own year in review (utils/yearPersonal.ts): GET /api/players/<id>/year/<year>?lang=nb, asked for only by
// a member who has said this player is them (app/[lang]/(site)/year/[year]/me); the language is the badges' (their
// titles from the Studio). 404 when the year's story isn't open yet (as /api/year/<year>) or there's none, or the
// player played no match in it.
//
// Not prerendered (an address per player, asked for by one member), so it writes nothing to the ISR cache: the CDN
// keeps each answer for 6 hours (results change once a night), as the account's overview (../dashboard).
import { getPlayer, getPlayerMatches } from "@/data/players";
import { getBadges } from "@/data/sanity";
import { getTournament } from "@/data/tournaments";
import { getYearStory } from "@/data/yearInReview";
import { createI18n, isLanguage } from "@/messages/i18n";
import type { Tournament } from "@/types";
import { badgeViewer, fillBadgeText, levelReached, levelView } from "@/utils/badges";
import { parseId } from "@/utils/parse";
import { yearStoryViewable } from "@/utils/yearInReview";
import { type PersonalBadge, personalStory } from "@/utils/yearPersonal";

/** At most this many of the year's tournaments are read (for their draws' luck and placings) */
const MAX_TOURNAMENTS = 40;

export async function GET(request: Request, { params }: RouteContext<"/api/players/[id]/year/[year]">) {
  const { id: idParam, year } = await params;
  const id = parseId(idParam);
  const lang = new URL(request.url).searchParams.get("lang");
  if (!isLanguage(lang)) return Response.json({ error: "Give ?lang=nb or en" }, { status: 400 });
  if (id === null) return Response.json({ error: "Give a player id" }, { status: 400 });
  if (!yearStoryViewable(+year, Date.now())) return Response.json({ error: "Not open yet" }, { status: 404, headers: { "Cache-Control": "public, s-maxage=60" } });
  const story = await getYearStory(+year);
  if (!story) return Response.json({ error: "No story for that year" }, { status: 404 });
  const player = await getPlayer(id);
  if (!player) return Response.json({ error: "No such player" }, { status: 404 });
  const [matches, badges] = await Promise.all([getPlayerMatches(player), getBadges(lang)]);

  // The year's tournaments with a page (badmintonportalen id → Cup2000 id)
  const links = player.tournamentLinks ?? {};
  const played = new Set<number>();
  for (const list of Object.values(matches))
    for (const m of list ?? []) {
      if (!m.day.startsWith(year)) continue;
      const cup2000Id = links[m.key?.match(/^T(\d+)/)?.[1] ?? ""];
      if (cup2000Id) played.add(cup2000Id);
    }
  const tournaments = (await Promise.all([...played].slice(0, MAX_TOURNAMENTS).map(getTournament))).filter((t): t is Tournament => !!t);

  // The year's badges as their player page shows them; a milestone with the level it reached among all its levels
  const { num } = createI18n(lang);
  const viewBadge = badgeViewer(badges, num);
  const byKey = new Map(badges.filter((b) => b.key).map((b) => [b.key, b]));
  const earned: PersonalBadge[] = [];
  for (const award of (player.achievements ?? []).filter((a) => a.date.startsWith(year)).sort((a, b) => b.date.localeCompare(a.date))) {
    const view = viewBadge(award);
    const badge = byKey.get(award.badge);
    if (!view || !badge) continue;
    if (award.value === undefined || !badge.levels.length) {
      earned.push(view);
      continue;
    }
    const level = levelReached(badge, award.value);
    const levels = badge.levels.map((l) => {
      const at = levelView(badge, l.level);
      return { level: l.level, title: fillBadgeText(at.title, [{ ...award, level: l.level }], num), art: at.art, reached: l.level <= award.value! };
    });
    earned.push({ ...view, value: award.value, level, levels });
  }
  const personal = personalStory(+year, player, matches, tournaments, story.matchCounts, story.lastYear?.matchCounts ?? null, earned, story.everyone);
  if (!personal) return Response.json({ error: "No matches that year" }, { status: 404 });
  return Response.json(personal, { headers: { "Cache-Control": "public, s-maxage=21600, stale-while-revalidate=3600" } });
}
