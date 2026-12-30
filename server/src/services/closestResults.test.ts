import { describe, expect, it } from "vitest";
import { keepClosestResults } from "./closestResults.js";

function createResults(scores: number[]) {
  return scores.map((score, index) => ({
    index,
    content: `Chunk ${index}`,
    score,
  }));
}

function keptIndexes(scores: number[]) {
  return keepClosestResults(createResults(scores)).map(({ index }) => index);
}

describe("keepClosestResults", () => {
  it("keeps only the best result when the others are far behind", () => {
    expect(keptIndexes([0.88, 0.7, 0.68])).toEqual([0]);
  });

  it("keeps results that are close to the best one", () => {
    expect(keptIndexes([0.75, 0.7, 0.59])).toEqual([0, 1]);
  });

  it("keeps the best result even when its score is low", () => {
    expect(keptIndexes([0.3, 0.1])).toEqual([0]);
    expect(keptIndexes([-0.2, -0.5])).toEqual([0]);
  });

  it("returns an empty list when there are no results", () => {
    expect(keptIndexes([])).toEqual([]);
  });
});
