// A tournament's link preview, at /tournaments/<id>/preview.png (for all its views and events): its
// name, dates, and its events and participants (each player once, however many events they're in)
import { previewCard } from "@/components/seo/PreviewCard";
import { getTournament } from "@/data/tournaments";
import { createI18n, isLanguage } from "@/messages/i18n";
import { parseId } from "@/utils/parse";

export async function GET(_request: Request, { params }: { params: Promise<{ lang: string; id: string }> }) {
  const { lang, id: rawId } = await params;
  if (!isLanguage(lang)) return new Response(null, { status: 404 });
  const i18n = createI18n(lang);
  const { t, num, dateRange } = i18n;
  const id = parseId(rawId);
  const tour = id !== null ? await getTournament(id) : null;
  if (!tour) return new Response(null, { status: 404 });
  const participants = new Set(tour.events.flatMap((e) => e.entries.flatMap((x) => x.players.map((p) => p.id ?? `${p.name}|${p.club ?? ""}`)))).size;
  return previewCard(i18n, {
    kicker: t("seo.preview.tournament"),
    title: tour.name,
    subtitle: tour.startDate ? dateRange(tour.startDate, tour.endDate) : undefined,
    stats: [{ value: num(tour.events.length), label: t("seo.preview.events") }, ...(participants ? [{ value: num(participants), label: t("seo.preview.participants") }] : [])],
  });
}
