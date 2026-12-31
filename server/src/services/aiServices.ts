import type { TextChunk } from "./chunkingService.js";
import type { EmbeddedChunk, SearchResult } from "./semanticSearchService.js";

export interface AiServices {
  summarizeDocument(content: string): Promise<string>;

  answerQuestion(question: string, chunks: TextChunk[]): Promise<string>;

  prepareChunks(chunks: TextChunk[]): Promise<EmbeddedChunk[]>;

  semanticSearch(
    query: string,
    chunks: TextChunk[],
    topK?: number,
    minSimilarityScore?: number,
  ): Promise<SearchResult[]>;

  semanticSearchPrepared(
    query: string,
    chunks: EmbeddedChunk[],
    topK?: number,
    minSimilarityScore?: number,
  ): Promise<SearchResult[]>;
}
