"use client";

// The year in review's pages before it opens (utils/yearInReview.ts): the whole page under the front page card's night
// sky (.night-sky on the body, the same in every theme; its gradient and fireworks between the site's header and
// footer): the name, the countdown, the
// fireworks, the tournaments still waited for and the nudge to get an account ready. The pages are static, so the
// time is the browser's: until it's known, the story's black. The story itself isn't in the page: it's read from
// /api/year/<year>, which refuses it until it opens, so the time here only picks what to show. In development the
// story shows at once, and ?countdown shows this page instead.
import { type ReactNode, useEffect, useState } from "react";
import { Countdown, Fireworks, GetReady, NightSky, useNow, Waiting } from "@/components/home/YearReviewCard";
import { useI18n } from "@/messages/client";
import { YEAR_REVIEW, yearReviewViewable } from "@/utils/yearInReview";
import type { YearWaiting } from "./types";

export default function YearGate({ waiting, children }: { waiting: YearWaiting | null; children: ReactNode }) {
  const { t } = useI18n();
  const now = useNow();
  // In development, ?countdown previews this page (read in the browser: the first render is the black either way)
  const [countdown] = useState(() => process.env.NODE_ENV === "development" && typeof window !== "undefined" && new URLSearchParams(window.location.search).has("countdown"));
  const closed = now !== null && (!yearReviewViewable(now) || countdown);
  // The whole page is the night sky while it's closed: the header and footer too (their colours are the palette's)
  useEffect(() => {
    if (!closed) return;
    document.body.classList.add("night-sky");
    return () => document.body.classList.remove("night-sky");
  }, [closed]);
  if (now === null) return <div className="fixed-palette fixed inset-0 z-[100] bg-black" />;
  if (!closed) return children;
  return (
    <section className="night-sky relative isolate overflow-hidden bg-white min-h-[calc(100dvh-var(--header-offset))]">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10">
        <NightSky />
      </div>
      <div className="base-container px-4 py-12 md:py-16">
        <h1 className="h1 mb-4">{t("year.name", { year: YEAR_REVIEW.year })}</h1>
        <p className="text-lg text-gray-700 mb-10 max-w-3xl">{t("home.yearReview.description")}</p>
        <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
          <div className="min-w-0">
            <Countdown now={now} />
          </div>
          <Fireworks className="md:w-[28rem]" />
        </div>
        <div className="max-w-3xl">
          <Waiting waiting={waiting} />
          <GetReady />
        </div>
      </div>
    </section>
  );
}
