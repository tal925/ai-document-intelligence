import { generateEmbedding } from "./embeddingService.js";
import { cosineSimilarity } from "./similarityService.js";
import type { TextChunk } from "./chunkingService.js";

// A document chunk with its embedding already calculated.
export interface EmbeddedChunk extends TextChunk {
  embedding: number[];
}

export interface SearchResult extends TextChunk {
  score: number;
}

// Maximum number of embedding requests running at the same time.
const MAX_PARALLEL_EMBEDDINGS = 5;

// Calculate embeddings for document chunks so they can be reused.
export async function prepareChunks(
  chunks: TextChunk[],
): Promise<EmbeddedChunk[]> {
  const results: EmbeddedChunk[] = new Array(chunks.length);
  let nextIndex = 0;
  let failed = false;

  // Each worker takes the next chunk until none are left or one fails.
  async function worker(): Promise<void> {
    while (!failed && nextIndex < chunks.length) {
      const index = nextIndex++;
      const chunk = chunks[index]!;

      try {
        const embedding = await generateEmbedding(chunk.content);
        results[index] = { ...chunk, embedding };
      } catch (error) {
        failed = true;
        throw error;
      }
    }
  }

  await Promise.all(Array.from({ length: MAX_PARALLEL_EMBEDDINGS }, worker));

  return results;
}

// Minimum similarity score for a relevant search result.
export const MIN_SIMILARITY_SCORE = 0.62;

// Search chunks whose embeddings have already been calculated.
export async function semanticSearchPrepared(
  query: string,
  chunks: EmbeddedChunk[],
  topK: number = 3,
  minSimilarityScore: number = MIN_SIMILARITY_SCORE,
): Promise<SearchResult[]> {
  if (!query.trim()) {
    throw new Error("Query cannot be empty");
  }

  if (!Number.isInteger(topK) || topK <= 0) {
    throw new Error("topK must be a positive integer");
  }

  if (chunks.length === 0) {
    return [];
  }

  const queryEmbedding = await generateEmbedding(query);

  const results: SearchResult[] = chunks.map((chunk) => ({
    index: chunk.index,
    content: chunk.content,
    score: cosineSimilarity(queryEmbedding, chunk.embedding),
  }));

  return results
    .filter((result) => result.score >= minSimilarityScore)
    .sort((a, b) => b.score - a.score)
    .slice(0, topK);
}

// Keep the original function working for existing callers.
export async function semanticSearch(
  query: string,
  chunks: TextChunk[],
  topK: number = 3,
): Promise<SearchResult[]> {
  if (!query.trim()) {
    throw new Error("Query cannot be empty");
  }

  if (!Number.isInteger(topK) || topK <= 0) {
    throw new Error("topK must be a positive integer");
  }

  if (chunks.length === 0) {
    return [];
  }

  const preparedChunks = await prepareChunks(chunks);
  return semanticSearchPrepared(query, preparedChunks, topK);
}
