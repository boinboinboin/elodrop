// The year in review's files (pipeline/site/year-story.mjs): each year's story, and the tournaments it still waits
// for. The story is served only through /api/year/<year>, which refuses it until it opens: no page has it in its
// HTML. In the data bucket (public, as is this code) it has a name only the pipeline and the site can work out, so
// it can't be read from there before either (pipeline/site/export.mjs storyPath).
import { createHash } from "node:crypto";
import type { YearStory, YearWaiting } from "@/components/year-in-review/types";
import { load } from "./load";

/** The story's file: its plain name from a local export (DATA_DIR), else hashed with REVALIDATE_SECRET as the pipeline does */
function storyPath(year: number): string | null {
  if (process.env.DATA_DIR) return `year/${year}.json`;
  const secret = process.env.REVALIDATE_SECRET;
  if (!secret) return null;
  return `year/${year}-${createHash("sha256").update(`year-story:${year}:${secret}`).digest("hex").slice(0, 32)}.json`;
}

export const getYearStory = async (year: number) => {
  const path = storyPath(year);
  return path ? load<YearStory>(path) : null;
};
export const getYearWaiting = async (year: number) => load<YearWaiting>(`year/${year}-waiting.json`);
