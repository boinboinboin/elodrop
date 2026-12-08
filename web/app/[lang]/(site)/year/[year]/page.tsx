// The year in review (/year/2026): the year's story, full screen (components/year-in-review). The page has only the
// tournaments it waits for (the countdown's list, before it opens); the story is read in the browser from
// /api/year/<year>, which refuses it until it opens (utils/yearInReview.ts). Kept out of search engines.
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import YearInReview from "@/components/year-in-review/Slides";
import { getYearWaiting } from "@/data/yearInReview";
import { getI18n } from "@/messages/server";
import { pageMetadata } from "@/utils/metadata";
import { YEAR_REVIEW_YEARS } from "@/utils/yearInReview";

// Allowed to block a navigation until the page is rendered: its URL (params) is read outside Suspense, on
// purpose (no loading text first); without this, dev warns that the navigation isn't instant
export const instant = false;

export async function generateMetadata({ params }: PageProps<"/[lang]/year/[year]">): Promise<Metadata> {
  const { year } = await params;
  const i18n = await getI18n();
  const { t } = i18n;
  return pageMetadata(i18n, { title: t("year.metadata.title", { year }), description: t("year.metadata.description", { year }), path: `/year/${year}`, index: false });
}

export const generateStaticParams = async () => YEAR_REVIEW_YEARS.map((year) => ({ year: String(year) }));

export default async function YearPage({ params }: PageProps<"/[lang]/year/[year]">) {
  const { year } = await params;
  if (!YEAR_REVIEW_YEARS.includes(+year)) notFound();
  const waiting = await getYearWaiting(+year);
  // The slide shown is in the address (?s=), known only in the browser: until then, the story's black
  return (
    <Suspense fallback={<div className="fixed-palette fixed inset-0 z-[100] bg-black" />}>
      <YearInReview year={+year} path={`/year/${year}`} waiting={waiting} />
    </Suspense>
  );
}
