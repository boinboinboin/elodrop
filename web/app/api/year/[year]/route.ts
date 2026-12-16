// The year in review's story (data/yearInReview.ts): GET /api/year/2026, for its page (components/year-in-review).
// Refused (404) until the story opens (utils/yearInReview.ts; in development at once): the pages are static and the
// story isn't in them, so this is the only way to it, and the time is checked here, on the server.
//
// Not prerendered (it depends on the time), so it writes nothing to the ISR cache: the CDN keeps the story for an hour
// (it changes once a night), and the refusal a minute, so the story is there within a minute of opening. Every
// player's counts (`everyone`, for the personal story) are left out.
import { connection } from "next/server";
import { getYearStory } from "@/data/yearInReview";
import { yearStoryViewable } from "@/utils/yearInReview";

export async function GET(_request: Request, { params }: RouteContext<"/api/year/[year]">) {
  const { year } = await params;
  await connection();
  if (!yearStoryViewable(+year, Date.now())) return Response.json({ error: "Not open yet" }, { status: 404, headers: { "Cache-Control": "public, s-maxage=60" } });
  const story = await getYearStory(+year);
  if (!story) return Response.json({ error: "No story for that year" }, { status: 404, headers: { "Cache-Control": "public, s-maxage=60" } });
  // Everyone's counts are for the personal story's ranks only (api/players/[id]/year)
  return Response.json({ ...story, everyone: undefined }, { headers: { "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=3600" } });
}
