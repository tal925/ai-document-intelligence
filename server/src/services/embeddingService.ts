import { ai } from "./geminiClient.js";
import { withRetry } from "./retryService.js";

export async function generateEmbedding(text: string): Promise<number[]> {
  if (!text.trim()) {
    throw new Error("Text cannot be empty");
  }

  const response = await withRetry(() =>
    ai.models.embedContent({
      model: "gemini-embedding-2",
      contents: text,
    }),
  );

  const values = response.embeddings?.[0]?.values;

  if (!values || values.length === 0) {
    throw new Error("Gemini returned an empty embedding");
  }

  return values;
}
