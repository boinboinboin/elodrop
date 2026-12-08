// A member's own year in review (/year/2026/me): one static page for everyone, the story read in the browser for the
// player the member has said is them (components/year-in-review/PersonalSlides.tsx, from
// /api/players/<id>/year/<year>). Kept out of search engines: it's different for each member, and empty without one.
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import PersonalYear from "@/components/year-in-review/PersonalSlides";
import YearGate from "@/components/year-in-review/YearGate";
import { getI18n } from "@/messages/server";
import { getYearWaiting } from "@/data/yearInReview";
import { pageMetadata } from "@/utils/metadata";
import { YEAR_REVIEW_YEARS } from "@/utils/yearInReview";

// As the year's story (../page.tsx): its URL read outside Suspense, on purpose
export const instant = false;

export async function generateMetadata({ params }: PageProps<"/[lang]/year/[year]/me">): Promise<Metadata> {
  const { year } = await params;
  const i18n = await getI18n();
  const { t } = i18n;
  return pageMetadata(i18n, { title: t("year.me.metadata.title", { year }), description: t("year.me.metadata.description", { year }), path: `/year/${year}/me`, index: false });
}

export const generateStaticParams = async () => YEAR_REVIEW_YEARS.map((year) => ({ year: String(year) }));

export default async function PersonalYearPage({ params }: PageProps<"/[lang]/year/[year]/me">) {
  const { year } = await params;
  if (!YEAR_REVIEW_YEARS.includes(+year)) notFound();
  const waiting = await getYearWaiting(+year);
  return (
    <Suspense fallback={<div className="fixed-palette fixed inset-0 z-[100] bg-black" />}>
      <YearGate waiting={waiting}>
        <PersonalYear year={+year} />
      </YearGate>
    </Suspense>
  );
}
