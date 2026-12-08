// The year in review (/year/2026): the year's story, full screen (components/year-in-review). A preview for now: the
// story is the figures script's file (preview-2026.json), the page unlinked and kept out of search engines until
// it's published after the year's last tournament weekend.
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import preview from "@/components/year-in-review/preview-2026.json";
import YearInReview from "@/components/year-in-review/Slides";
import type { YearStory } from "@/components/year-in-review/types";
import { getI18n } from "@/messages/server";
import { pageMetadata } from "@/utils/metadata";

const STORIES: Record<string, YearStory> = { "2026": preview as YearStory };

// Allowed to block a navigation until the page is rendered: its URL (params) is read outside Suspense, on
// purpose (no loading text first); without this, dev warns that the navigation isn't instant
export const instant = false;

export async function generateMetadata({ params }: PageProps<"/[lang]/year/[year]">): Promise<Metadata> {
  const { year } = await params;
  const i18n = await getI18n();
  const { t } = i18n;
  return pageMetadata(i18n, { title: t("year.metadata.title", { year }), description: t("year.metadata.description", { year }), path: `/year/${year}`, index: false });
}

export const generateStaticParams = async () => Object.keys(STORIES).map((year) => ({ year }));

export default async function YearPage({ params }: PageProps<"/[lang]/year/[year]">) {
  const { year } = await params;
  const story = STORIES[year];
  if (!story) notFound();
  // The slide shown is in the address (?s=), known only in the browser: until then, the story's black
  return (
    <Suspense fallback={<div className="fixed-palette fixed inset-0 z-[100] bg-black" />}>
      <YearInReview story={story} path={`/year/${year}`} />
    </Suspense>
  );
}
