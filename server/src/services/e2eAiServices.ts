import type { AiServices } from "./aiServices.js";
import type { EmbeddedChunk, SearchResult } from "./semanticSearchService.js";
import type { TextChunk } from "./chunkingService.js";

// Deterministic AI services used only by end-to-end tests.
export const e2eAiServices: AiServices = {
  async summarizeDocument(content: string): Promise<string> {
    return `Test summary: ${content.slice(0, 200)}`;
  },

  async answerQuestion(question: string, chunks: TextChunk[]): Promise<string> {
    const matchingChunk = chunks.find((chunk) =>
      chunk.content.toLowerCase().includes(question.toLowerCase()),
    );

    if (matchingChunk) {
      return `Test answer based on document: ${matchingChunk.content}`;
    }

    return `Test answer: ${chunks[0]?.content ?? "No document content available."}`;
  },

  async prepareChunks(chunks: TextChunk[]): Promise<EmbeddedChunk[]> {
    return chunks.map((chunk) => ({
      ...chunk,
      embedding: [1, 0, 0],
    }));
  },

  async semanticSearch(
    query: string,
    chunks: TextChunk[],
    topK = 3,
  ): Promise<SearchResult[]> {
    const normalizedQuery = query.toLowerCase();

    return chunks
      .filter((chunk) => chunk.content.toLowerCase().includes(normalizedQuery))
      .slice(0, topK)
      .map((chunk) => ({
        ...chunk,
        score: 0.99,
      }));
  },

  async semanticSearchPrepared(
    query: string,
    chunks: EmbeddedChunk[],
    topK = 3,
  ): Promise<SearchResult[]> {
    const normalizedQuery = query.toLowerCase();

    return chunks
      .filter((chunk) => chunk.content.toLowerCase().includes(normalizedQuery))
      .slice(0, topK)
      .map((chunk) => ({
        index: chunk.index,
        content: chunk.content,
        score: 0.99,
      }));
  },
};
