import "dotenv/config";

import {
  prepareChunks,
  semanticSearchPrepared,
} from "../services/semanticSearchService.js";

import {
  keepClosestResults,
  QUESTION_MIN_SCORE,
  QUESTION_TOP_K,
} from "../services/closestResults.js";
import { answerQuestion } from "../services/geminiService.js";
import { evaluateAnswers } from "../services/answerEvaluationService.js";

import { answerEvaluationDocuments } from "../services/fixtures/answer-evaluation/answerEvaluationDataset.js";

async function runAnswerEvaluation(): Promise<void> {
  console.log("Starting answer evaluation...");

  const evaluatedCases = [];

  for (const { name, chunks, cases } of answerEvaluationDocuments) {
    console.log(`\n${name}`);

    const preparedChunks = await prepareChunks(chunks);

    for (const { question, ...evaluationCase } of cases) {
      const results = keepClosestResults(
        await semanticSearchPrepared(
          question,
          preparedChunks,
          QUESTION_TOP_K,
          QUESTION_MIN_SCORE,
        ),
      );
      const answer = await answerQuestion(question, results);

      evaluatedCases.push({ ...evaluationCase, answer, requiresHebrew: true });

      console.log(`\n${evaluationCase.id} (${results.length} chunks)`);
      console.log(`Question: ${question}`);
      console.log(`Answer: ${answer}`);
    }
  }

  const report = evaluateAnswers(evaluatedCases);

  console.log("\n========== ANSWER EVALUATION REPORT ==========\n");

  console.log(`Total cases: ${report.totalCases}`);
  console.log(`Correct answers: ${report.correctAnswers}`);
  console.log(`Incorrect answers: ${report.incorrectAnswers}`);

  console.log(`Answer accuracy: ${(report.answerAccuracy * 100).toFixed(2)}%`);
  console.log(`Fact coverage: ${(report.factCoverage * 100).toFixed(2)}%`);

  console.log(
    `Abstention accuracy: ${(report.abstentionAccuracy * 100).toFixed(2)}%`,
  );

  console.log("\n========== CASE RESULTS ==========\n");

  for (const result of report.results) {
    console.log(`${result.id}: ${result.isCorrect ? "PASS" : "FAIL"}`);

    if (result.missingFacts.length > 0) {
      console.log(`Missing facts: ${result.missingFacts.join(", ")}`);
    }
  }

  console.log("\nAnswer evaluation completed.");
}

runAnswerEvaluation().catch((error: unknown) => {
  console.error("Answer evaluation failed.");
  process.exitCode = 1;
});
