import { generateEmbedding } from "./embeddingService.js";
import { cosineSimilarity } from "./similarityService.js";
import type { TextChunk } from "./chunkingService.js";

export interface EmbeddedChunk extends TextChunk {
  embedding: number[];
}

export interface SearchResult extends TextChunk {
  score: number;
}

const MAX_PARALLEL_EMBEDDINGS = 5;

export async function prepareChunks(
  chunks: TextChunk[],
): Promise<EmbeddedChunk[]> {
  const results: EmbeddedChunk[] = new Array(chunks.length);
  let nextIndex = 0;
  let failed = false;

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

export const MIN_SIMILARITY_SCORE = 0.62;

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

  const results: SearchResult[] = chunks.map(({ embedding, ...chunk }) => ({
    ...chunk,
    score: cosineSimilarity(queryEmbedding, embedding),
  }));

  return results
    .filter((result) => result.score >= minSimilarityScore)
    .sort((a, b) => b.score - a.score)
    .slice(0, topK);
}

export async function semanticSearch(
  query: string,
  chunks: TextChunk[],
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

  const preparedChunks = await prepareChunks(chunks);
  return semanticSearchPrepared(
    query,
    preparedChunks,
    topK,
    minSimilarityScore,
  );
}
