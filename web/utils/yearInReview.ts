// The year in review's editions: when each opens (the front page counts down to it, and the story stays closed until
// then) and until when the front page shows it. 2026: the last tournaments are played on Monday 28 December, so
// Tuesday's nightly run (03:15) has them, and the evening leaves time for a manual run if results come in late.
export const YEAR_REVIEW = {
  year: 2026,
  /** When the story opens (Norwegian time) */
  opens: "2026-12-29T18:00:00+01:00",
  /** The last day the front page shows its card */
  until: "2027-01-31",
} as const;

/** Whether the story has opened at `now` */
export const yearReviewOpen = (now: number) => now >= Date.parse(YEAR_REVIEW.opens);

/** Whether the story may be shown at `now`: once it's open, and always in development, so it can be previewed */
export const yearReviewViewable = (now: number) => process.env.NODE_ENV === "development" || yearReviewOpen(now);

/** The years with a story (their pages are made at build) */
export const YEAR_REVIEW_YEARS: readonly number[] = [YEAR_REVIEW.year];

/** Whether a year's story may be served at `now`: an earlier edition's always, this one's once it's viewable */
export const yearStoryViewable = (year: number, now: number) => YEAR_REVIEW_YEARS.includes(year) && (year < YEAR_REVIEW.year || yearReviewViewable(now));

/** Whether the front page still shows the card at `now` (to the end of its last day, Norwegian time) */
export const yearReviewShown = (now: number) => now < Date.parse(`${YEAR_REVIEW.until}T24:00:00+01:00`);
