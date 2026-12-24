import "dotenv/config";

import {
  prepareChunks,
  semanticSearchPrepared,
} from "../services/semanticSearchService.js";

import type { SearchResult } from "../services/semanticSearchService.js";

import { evaluateRetrieval } from "../services/retrievalEvaluationService.js";

import {
  evaluationCases,
  evaluationChunks,
} from "../services/fixtures/retrieval-evaluation/retrievalEvaluationDataset.js";
import { expandContext } from "../services/contextExpansionService.js";

const TOP_K = 10;
const EVALUATION_MIN_SIMILARITY_SCORE = -1;

const SIMILARITY_THRESHOLDS = [0.62, 0.65, 0.7, 0.75, 0.8, 0.85];
const FOCUSED_CASE_IDS = [
  "attendance-process-combined",
  "remote-work-days",
  "support-escalation",
];

const FOCUSED_THRESHOLD = 0.7;

interface EvaluatedCase {
  id: string;
  searchResults: SearchResult[];
  relevantChunkIndexes: number[];
}

async function runRetrievalEvaluation(): Promise<void> {
  console.log("Starting real Gemini retrieval evaluation...");
  console.log(`Dataset: ${evaluationChunks.length} chunks`);
  console.log(`Evaluation cases: ${evaluationCases.length}`);
  console.log(`Top K: ${TOP_K}`);
  console.log("");

  const startTime = Date.now();

  console.log("Generating document chunk embeddings...");
  const preparedChunks = await prepareChunks(evaluationChunks);

  console.log(`Generated ${preparedChunks.length} chunk embeddings.`);
  console.log("");

  const evaluatedCases: EvaluatedCase[] = [];

  for (const [index, evaluationCase] of evaluationCases.entries()) {
    console.log(
      `[${index + 1}/${evaluationCases.length}] Evaluating: ${evaluationCase.id}`,
    );

    const searchResults = await semanticSearchPrepared(
      evaluationCase.question,
      preparedChunks,
      TOP_K,
      EVALUATION_MIN_SIMILARITY_SCORE,
    );

    evaluatedCases.push({
      id: evaluationCase.id,
      searchResults,
      relevantChunkIndexes: evaluationCase.relevantChunkIndexes,
    });

    console.log(
      `  Retrieved: ${
        searchResults.length > 0
          ? searchResults
              .map(
                (result) =>
                  `${result.index} (score: ${result.score.toFixed(3)})`,
              )
              .join(", ")
          : "none"
      }`,
    );
  }

  console.log("");
  console.log("========== THRESHOLD SWEEP ==========");
  console.log(
    "Threshold | Answerable Recall | Answerable Precision | Unanswerable FPR",
  );
  console.log(
    "----------|------------------|----------------------|-----------------",
  );

  for (const threshold of SIMILARITY_THRESHOLDS) {
    const directEvaluationInputs = evaluatedCases.map((evaluationCase) => {
      const thresholdResults = evaluationCase.searchResults
        .filter((result) => result.score >= threshold)
        .slice(0, TOP_K);

      return {
        id: evaluationCase.id,
        retrievedChunkIndexes: thresholdResults.map((result) => result.index),
        relevantChunkIndexes: evaluationCase.relevantChunkIndexes,
      };
    });

    const expandedEvaluationInputs = evaluatedCases.map((evaluationCase) => {
      const thresholdResults = evaluationCase.searchResults
        .filter((result) => result.score >= threshold)
        .slice(0, TOP_K);

      const expandedChunks = expandContext(thresholdResults, preparedChunks);

      return {
        id: evaluationCase.id,
        retrievedChunkIndexes: expandedChunks.map((chunk) => chunk.index),
        relevantChunkIndexes: evaluationCase.relevantChunkIndexes,
      };
    });

    const directReport = evaluateRetrieval(directEvaluationInputs);
    const expandedReport = evaluateRetrieval(expandedEvaluationInputs);

    console.log(`\nThreshold: ${threshold.toFixed(2)}`);

    console.log("Direct retrieval:");
    console.log(
      `  Recall: ${(directReport.answerableRecall * 100).toFixed(2)}%`,
    );
    console.log(
      `  Precision: ${(directReport.answerablePrecision * 100).toFixed(2)}%`,
    );
    console.log(
      `  Unanswerable FPR: ${(directReport.unanswerableFalsePositiveRate * 100).toFixed(2)}%`,
    );

    console.log("Expanded context:");
    console.log(
      `  Recall: ${(expandedReport.answerableRecall * 100).toFixed(2)}%`,
    );
    console.log(
      `  Precision: ${(expandedReport.answerablePrecision * 100).toFixed(2)}%`,
    );
    console.log(
      `  Unanswerable FPR: ${(expandedReport.unanswerableFalsePositiveRate * 100).toFixed(2)}%`,
    );
  }

  console.log("");
  console.log("========== FOCUSED CONTEXT ANALYSIS ==========");
  console.log(`Threshold: ${FOCUSED_THRESHOLD}`);

  for (const evaluationCase of evaluatedCases.filter((item) =>
    FOCUSED_CASE_IDS.includes(item.id),
  )) {
    const directResults = evaluationCase.searchResults.filter(
      (result) => result.score >= FOCUSED_THRESHOLD,
    );

    const expandedChunks = expandContext(directResults, preparedChunks);

    const directIndexes = new Set(directResults.map((result) => result.index));

    console.log(`\nCase: ${evaluationCase.id}`);
    console.log("Direct retrieval:");

    for (const result of directResults) {
      const relevant = evaluationCase.relevantChunkIndexes.includes(
        result.index,
      );

      console.log(
        `  Chunk ${result.index} | score: ${result.score.toFixed(3)} | relevant: ${relevant}`,
      );
    }

    console.log("Expanded context:");

    for (const chunk of expandedChunks) {
      const relevant = evaluationCase.relevantChunkIndexes.includes(
        chunk.index,
      );
      const addedByExpansion = !directIndexes.has(chunk.index);

      console.log(
        `  Chunk ${chunk.index} | relevant: ${relevant} | added by expansion: ${addedByExpansion}`,
      );
    }
  }

  const durationSeconds = ((Date.now() - startTime) / 1000).toFixed(1);

  console.log("");
  console.log(`Evaluation completed in ${durationSeconds}s.`);
}

runRetrievalEvaluation().catch((error: unknown) => {
  console.error("Retrieval evaluation failed:", error);
  process.exitCode = 1;
});
