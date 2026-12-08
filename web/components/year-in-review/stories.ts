// The year in review's stories by year. For now the figures script's preview file (preview-2026.json); the pipeline
// will write each year's story to the data files instead.
import preview from "./preview-2026.json";
import type { YearStory } from "./types";

export const STORIES: Record<string, YearStory> = { "2026": preview as YearStory };
