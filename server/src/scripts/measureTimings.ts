import "dotenv/config";

import { performance } from "node:perf_hooks";
import { chunkDocument } from "../services/chunkingService.js";
import { extractTextFromFile } from "../services/documentTextService.js";
import { answerQuestion, summarizeDocument } from "../services/geminiService.js";
import {
  prepareChunks,
  semanticSearchPrepared,
} from "../services/semanticSearchService.js";
import { evaluationChunks } from "../services/fixtures/retrieval-evaluation/retrievalEvaluationDataset.js";

const TEXT_LENGTH = 100_000;
const MEASURED_CHUNKS = 10;
const QUESTIONS = [
  "How many days per week can employees work remotely?",
  "When do employees receive their salary?",
  "What must new employees complete during their first week?",
];

async function measure<T>(
  name: string,
  action: () => Promise<T>,
): Promise<T> {
  const start = performance.now();
  const result = await action();
  const seconds = (performance.now() - start) / 1000;

  console.log(`${name}: ${seconds.toFixed(2)}s`);
  return result;
}

async function run(): Promise<void> {
  const paragraph = evaluationChunks.map(({ content }) => content).join("\n");
  const text = `${paragraph}\n`
    .repeat(Math.ceil(TEXT_LENGTH / paragraph.length))
    .slice(0, TEXT_LENGTH);

  const allChunks = await measure("Read and split 100,000 characters", async () =>
    chunkDocument(await extractTextFromFile(Buffer.from(text), "txt")),
  );
  const chunks = allChunks.slice(0, MEASURED_CHUNKS);

  console.log(`Chunks: ${allChunks.length}, sent to Gemini: ${chunks.length}`);

  const prepared = await measure("Prepare chunks", () => prepareChunks(chunks));

  await measure("Summary", () =>
    summarizeDocument(chunks.map(({ content }) => content).join("\n")),
  );

  for (const question of QUESTIONS) {
    const results = await measure("Search", () =>
      semanticSearchPrepared(question, prepared),
    );

    if (results.length === 0) {
      console.log("No matching chunks, answer skipped");
      continue;
    }

    await measure("Answer", () => answerQuestion(question, results));
  }
}

run().catch(() => {
  console.error("Timing measurement failed.");
  process.exitCode = 1;
});
