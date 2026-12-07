// The comparison with the official ranking (pipeline/tools/compare-ranking.mjs, weekly; export.mjs
// ranking-comparison.json), for How it works' "Does it work?": null before the pipeline has made it.
import type { RankingComparison } from "@/types";
import { load } from "./load";

export const getComparison = () => load<RankingComparison>("ranking-comparison.json");
