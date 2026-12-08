"use client";

// The year in review's pages before it opens (utils/yearInReview.ts): the countdown and fireworks of the front page's
// card, in a card of the page, instead of the story. The pages are static, so the time is the browser's: until it's
// known, the story's black. In development the story shows at once.
import type { ReactNode } from "react";
import { Countdown, Fireworks, FireworksBackdrop, useNow } from "@/components/home/YearReviewCard";
import Card from "@/components/ui/Card";
import Section from "@/components/ui/Section";
import { useI18n } from "@/messages/client";
import { YEAR_REVIEW, yearReviewViewable } from "@/utils/yearInReview";

export default function YearGate({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  const now = useNow();
  if (now === null) return <div className="fixed-palette fixed inset-0 z-[100] bg-black" />;
  if (yearReviewViewable(now)) return children;
  return (
    <Section title={t("year.name", { year: YEAR_REVIEW.year })} intro={<p>{t("home.yearReview.description")}</p>}>
      <Card className="relative isolate max-w-2xl overflow-hidden">
        <div className="pointer-events-none absolute inset-0 -z-10">
          <FireworksBackdrop />
        </div>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <Countdown now={now} />
          </div>
          <Fireworks className="sm:w-96" />
        </div>
      </Card>
    </Section>
  );
}
