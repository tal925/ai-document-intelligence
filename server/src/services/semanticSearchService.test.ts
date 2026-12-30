import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./embeddingService.js", () => ({
  generateEmbedding: vi.fn(),
}));

import { generateEmbedding } from "./embeddingService.js";
import {
  MIN_SIMILARITY_SCORE,
  prepareChunks,
  semanticSearch,
  semanticSearchPrepared,
} from "./semanticSearchService.js";
import type { TextChunk } from "./chunkingService.js";

const mockGenerateEmbedding = vi.mocked(generateEmbedding);

describe("semanticSearch", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const chunks: TextChunk[] = [
    { index: 0, content: "Employees can work from home two days a week." },
    { index: 1, content: "The office is open from Sunday to Thursday." },
  ];

  it("should include chunks above the minimum similarity score", async () => {
    const preparedChunks = [
      {
        index: 0,
        content: "Above threshold",
        embedding: [0.63, Math.sqrt(1 - 0.63 ** 2)],
      },
      {
        index: 1,
        content: "Below threshold",
        embedding: [0.61, Math.sqrt(1 - 0.61 ** 2)],
      },
    ];

    mockGenerateEmbedding.mockResolvedValue([1, 0]);

    const results = await semanticSearchPrepared(
      "Boundary question",
      preparedChunks,
    );

    expect(results).toHaveLength(1);
    expect(results[0]?.index).toBe(0);
    expect(results[0]!.score).toBeGreaterThanOrEqual(MIN_SIMILARITY_SCORE);
  });

  it("should return chunks ranked by similarity", async () => {
    mockGenerateEmbedding.mockImplementation(async (text: string) => {
      if (text === "How many remote work days?") {
        return [1, 0];
      }

      if (text === "Employees can work from home two days a week.") {
        return [0.8, 0.2];
      }

      if (text === "The office is open from Sunday to Thursday.") {
        return [0.6, 0.8];
      }

      throw new Error(`Unexpected text: ${text}`);
    });

    const results = await semanticSearch("How many remote work days?", chunks);

    expect(results).toHaveLength(1);
    expect(results[0]?.index).toBe(0);
    expect(results[0]!.score).toBeGreaterThan(0.7);
  });

  it("should return only topK results", async () => {
    mockGenerateEmbedding
      .mockResolvedValueOnce([0.8, 0.6]) // Embedding for chunk 0
      .mockResolvedValueOnce([0.6, 0.8]) // Embedding for chunk 1
      .mockResolvedValueOnce([1, 0]); // Embedding for the query

    const results = await semanticSearch("Office question", chunks, 1);

    expect(results).toHaveLength(1);
    expect(results[0]?.index).toBe(0);
    expect(results[0]!.score).toBeGreaterThan(0.7);
  });

  it("should return an empty array when there are no chunks", async () => {
    const results = await semanticSearch("Any question", []);

    expect(results).toEqual([]);
    expect(mockGenerateEmbedding).not.toHaveBeenCalled();
  });

  it("should reject an empty query", async () => {
    await expect(semanticSearch("   ", chunks)).rejects.toThrow(
      "Query cannot be empty",
    );
  });

  it("should reject an invalid topK", async () => {
    await expect(semanticSearch("Question", chunks, 0)).rejects.toThrow(
      "topK must be a positive integer",
    );
  });
});

describe("prepareChunks", () => {
  const manyChunks: TextChunk[] = Array.from({ length: 20 }, (_, index) => ({
    index,
    content: String(index),
  }));

  beforeEach(() => {
    mockGenerateEmbedding.mockReset();
  });

  it("should run at most 5 requests at once and keep the chunk order", async () => {
    let active = 0;
    let maxActive = 0;

    mockGenerateEmbedding.mockImplementation(async (text: string) => {
      active++;
      maxActive = Math.max(maxActive, active);
      // Finish requests out of order.
      await new Promise((resolve) =>
        setTimeout(resolve, 5 - (Number(text) % 5)),
      );
      active--;
      return [Number(text)];
    });

    const result = await prepareChunks(manyChunks);

    expect(maxActive).toBe(5);
    expect(result).toEqual(
      manyChunks.map((chunk) => ({ ...chunk, embedding: [chunk.index] })),
    );
  });

  it("should not start more requests after one fails", async () => {
    const error = new Error("Gemini API failed");

    mockGenerateEmbedding.mockImplementation(async (text: string) => {
      if (text === "0") {
        throw error;
      }

      await new Promise((resolve) => setTimeout(resolve, 5));
      return [1];
    });

    await expect(prepareChunks(manyChunks)).rejects.toBe(error);
    await new Promise((resolve) => setTimeout(resolve, 30));

    expect(mockGenerateEmbedding).toHaveBeenCalledTimes(5);
  });

  it("should return an empty array when there are no chunks", async () => {
    await expect(prepareChunks([])).resolves.toEqual([]);
  });
});

describe("semanticSearchPrepared", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should filter out chunks below the minimum similarity score", async () => {
    const preparedChunks = [
      {
        index: 0,
        content: "Relevant information",
        embedding: [1, 0],
      },
      {
        index: 1,
        content: "Irrelevant information",
        embedding: [0, 1],
      },
    ];

    mockGenerateEmbedding.mockResolvedValue([1, 0]);

    const results = await semanticSearchPrepared(
      "Relevant question",
      preparedChunks,
    );

    expect(results).toHaveLength(1);
    expect(results[0]?.index).toBe(0);
  });

  it("should keep the location and leave out the embedding", async () => {
    mockGenerateEmbedding.mockResolvedValue([1, 0]);

    const chunk = {
      index: 0,
      content: "Text",
      page: 3,
      lastPage: 4,
      heading: "מבוא",
    };

    await expect(
      semanticSearchPrepared("Question", [{ ...chunk, embedding: [1, 0] }]),
    ).resolves.toEqual([{ ...chunk, score: 1 }]);
  });

  it("should return results sorted by similarity score", async () => {
    const preparedChunks = [
      {
        index: 0,
        content: "Second most relevant",
        embedding: [0.9, 0.1],
      },
      {
        index: 1,
        content: "Most relevant",
        embedding: [1, 0],
      },
    ];

    mockGenerateEmbedding.mockResolvedValue([1, 0]);

    const results = await semanticSearchPrepared(
      "Relevant question",
      preparedChunks,
    );

    expect(results.length).toBe(2);
    expect(results[0]?.index).toBe(1);
    expect(results[1]?.index).toBe(0);
    expect(results[0]!.score).toBeGreaterThan(results[1]!.score);
  });
});
