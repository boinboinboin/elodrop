"use client";

// A way to the member's own year in review (/year/<year>/me), under the front page card's night sky: on the account's
// Overview, while the story is open and the front page shows its card (utils/yearInReview.ts; in development at once).
// The time is the browser's, so nothing until it's known.
import { NightSky, useNow } from "@/components/home/YearReviewCard";
import { ArrowRight } from "@/components/SVG";
import Link from "@/components/ui/Link";
import { BUTTON } from "@/components/ui/styles";
import { useI18n } from "@/messages/client";
import { YEAR_REVIEW, yearReviewShown, yearReviewViewable } from "@/utils/yearInReview";

export default function MyYearLink({ className = "" }: { className?: string }) {
  const { t } = useI18n();
  const now = useNow();
  if (now === null || !yearReviewViewable(now) || !yearReviewShown(now)) return null;
  return (
    <div className={`night-sky relative isolate overflow-hidden bg-white p-4 md:p-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between ${className}`}>
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10">
        <NightSky />
      </div>
      <div className="min-w-0">
        <p className="text-2xl">{t("year.personal.readyTitle", { year: YEAR_REVIEW.year })}</p>
        <p className="text-gray-700 mt-1">{t("year.personal.readyText")}</p>
      </div>
      <Link href={`/year/${YEAR_REVIEW.year}/me`} className={`${BUTTON} shrink-0 self-start sm:self-center inline-flex items-center gap-2 px-4 py-2 font-semibold`}>
        {t("year.personal.readyButton")} <ArrowRight />
      </Link>
    </div>
  );
}
