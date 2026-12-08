"use client";

// The year in review's pages before it opens (utils/yearInReview.ts): the front page card's night sky, countdown,
// fireworks and the tournaments still waited for, in a card of the page, instead of the story. The pages are static,
// so the time is the browser's: until it's known, the story's black. The story itself isn't in the page: it's read
// from /api/year/<year>, which refuses it until it opens, so the time here only picks what to show. In development
// the story shows at once.
import type { ReactNode } from "react";
import { Countdown, Fireworks, GetReady, NightSky, useNow, Waiting } from "@/components/home/YearReviewCard";
import Card from "@/components/ui/Card";
import Section from "@/components/ui/Section";
import { useI18n } from "@/messages/client";
import { YEAR_REVIEW, yearReviewViewable } from "@/utils/yearInReview";
import type { YearWaiting } from "./types";

export default function YearGate({ waiting, children }: { waiting: YearWaiting | null; children: ReactNode }) {
  const { t } = useI18n();
  const now = useNow();
  if (now === null) return <div className="fixed-palette fixed inset-0 z-[100] bg-black" />;
  if (yearReviewViewable(now)) return children;
  return (
    <Section title={t("year.name", { year: YEAR_REVIEW.year })} intro={<p>{t("home.yearReview.description")}</p>}>
      <Card className="night-sky relative isolate max-w-3xl overflow-hidden">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10">
          <NightSky />
        </div>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <Countdown now={now} />
          </div>
          <Fireworks className="sm:w-96" />
        </div>
        <Waiting waiting={waiting} />
        <GetReady />
      </Card>
    </Section>
  );
}
