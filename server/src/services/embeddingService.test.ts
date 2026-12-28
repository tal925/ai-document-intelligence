import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { embedContentMock } = vi.hoisted(() => ({
  embedContentMock: vi.fn(),
}));

vi.mock("./geminiClient.js", () => ({
  ai: {
    models: {
      embedContent: embedContentMock,
    },
  },
}));

import { generateEmbedding } from "./embeddingService.js";

describe("generateEmbedding", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should return the embedding vector", async () => {
    embedContentMock.mockResolvedValue({
      embeddings: [{ values: [0.1, 0.2, 0.3] }],
    });

    const result = await generateEmbedding("Test document");

    expect(result).toEqual([0.1, 0.2, 0.3]);
    expect(embedContentMock).toHaveBeenCalledOnce();
    expect(embedContentMock).toHaveBeenCalledWith({
      model: "gemini-embedding-2",
      contents: "Test document",
    });
  });

  it("should reject empty text", async () => {
    await expect(generateEmbedding("   ")).rejects.toThrow(
      "Text cannot be empty",
    );

    expect(embedContentMock).not.toHaveBeenCalled();
  });

  it("should reject an empty embedding response", async () => {
    embedContentMock.mockResolvedValue({
      embeddings: [{ values: [] }],
    });

    await expect(generateEmbedding("Test document")).rejects.toThrow(
      "Gemini returned an empty embedding",
    );
  });

  it("should reject a response without embeddings", async () => {
    embedContentMock.mockResolvedValue({});

    await expect(generateEmbedding("Test document")).rejects.toThrow(
      "Gemini returned an empty embedding",
    );
  });

  it("should propagate an API error", async () => {
    embedContentMock.mockRejectedValue(new Error("Gemini API failed"));

    await expect(generateEmbedding("Test document")).rejects.toThrow(
      "Gemini API failed",
    );
    expect(embedContentMock).toHaveBeenCalledOnce();
  });

  describe("temporary API errors", () => {
    beforeEach(() => {
      vi.useFakeTimers();
      embedContentMock.mockReset();
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    // Errors the Gemini library throws for a lost connection and a timeout.
    it.each([
      ["a 503 response", { status: 503 }],
      ["a lost connection", new TypeError("fetch failed")],
      ["a timeout", new DOMException("Aborted", "AbortError")],
    ])("should retry after %s and then succeed", async (_name, error) => {
      embedContentMock
        .mockRejectedValueOnce(error)
        .mockResolvedValueOnce({ embeddings: [{ values: [0.1, 0.2] }] });

      const assertion = expect(
        generateEmbedding("Test document"),
      ).resolves.toEqual([0.1, 0.2]);
      await vi.runAllTimersAsync();

      await assertion;
      expect(embedContentMock).toHaveBeenCalledTimes(2);
    });

    it("should not retry a programming error", async () => {
      const error = new TypeError("Cannot read properties of undefined");
      embedContentMock.mockRejectedValue(error);

      await expect(generateEmbedding("Test document")).rejects.toBe(error);
      expect(embedContentMock).toHaveBeenCalledOnce();
    });

    it("should stop after three attempts", async () => {
      const error = { status: 429 };
      embedContentMock.mockRejectedValue(error);

      const assertion = expect(
        generateEmbedding("Test document"),
      ).rejects.toBe(error);
      await vi.runAllTimersAsync();

      await assertion;
      expect(embedContentMock).toHaveBeenCalledTimes(3);
    });
  });
});
