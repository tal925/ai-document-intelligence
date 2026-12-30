import type { SearchResult } from "./semanticSearchService.js";

export const QUESTION_TOP_K = 3;
export const QUESTION_MIN_SCORE = -1;
const MAX_SCORE_GAP = 0.1;

export function keepClosestResults(results: SearchResult[]): SearchResult[] {
  const bestScore = results[0]?.score ?? 0;

  return results.filter(({ score }) => score >= bestScore - MAX_SCORE_GAP);
}
