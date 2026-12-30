import { isNoAnswer } from "./noAnswer.js";

export interface AnswerEvaluationCase {
  id: string;
  answer: string;
  expectedFacts: string[];
  shouldAbstain: boolean;

  expectedFactAliases?: Record<string, string[]>;
  forbiddenPhrases?: string[];
  requiresHebrew?: boolean;
}

export interface AnswerCaseResult {
  id: string;
  isCorrect: boolean;
  abstained: boolean;
  missingFacts: string[];
  factCoverage: number;
}

export interface AnswerEvaluationReport {
  totalCases: number;
  correctAnswers: number;
  incorrectAnswers: number;
  answerAccuracy: number;
  factCoverage: number;
  abstentionAccuracy: number;
  results: AnswerCaseResult[];
}

function normalizeText(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function containsWholePhrase(text: string, phrase: string): boolean {
  const normalizedPhrase = normalizeText(phrase);

  if (!normalizedPhrase) {
    return false;
  }

  const pattern = new RegExp(
    `(?<![\\p{L}\\p{N}])${escapeRegExp(normalizedPhrase)}(?![\\p{L}\\p{N}])`,
    "u",
  );

  return pattern.test(text);
}

function factIsPresent(
  answer: string,
  fact: string,
  aliases: string[] = [],
): boolean {
  const normalizedAnswer = normalizeText(answer);

  const acceptedVariants = [fact, ...aliases];

  return acceptedVariants.some((variant) =>
    containsWholePhrase(normalizedAnswer, variant),
  );
}

function evaluateCase(evaluationCase: AnswerEvaluationCase): AnswerCaseResult {
  const abstained = isNoAnswer(evaluationCase.answer);

  const missingFacts = evaluationCase.expectedFacts.filter((fact) => {
    const aliases = evaluationCase.expectedFactAliases?.[fact] ?? [];

    return !factIsPresent(evaluationCase.answer, fact, aliases);
  });

  const factCoverage =
    evaluationCase.expectedFacts.length === 0
      ? 0
      : (evaluationCase.expectedFacts.length - missingFacts.length) /
        evaluationCase.expectedFacts.length;

  const hasForbiddenPhrase = (evaluationCase.forbiddenPhrases ?? []).some(
    (phrase) => factIsPresent(evaluationCase.answer, phrase),
  );

  const isWrongLanguage =
    evaluationCase.requiresHebrew === true &&
    !/\p{Script=Hebrew}/u.test(evaluationCase.answer);

  const isCorrect =
    !hasForbiddenPhrase &&
    !isWrongLanguage &&
    (evaluationCase.shouldAbstain
      ? abstained
      : !abstained && missingFacts.length === 0);

  return {
    id: evaluationCase.id,
    isCorrect,
    abstained,
    missingFacts,
    factCoverage,
  };
}

export function evaluateAnswers(
  cases: AnswerEvaluationCase[],
): AnswerEvaluationReport {
  const results = cases.map(evaluateCase);

  const average = (values: number[]): number =>
    values.length === 0
      ? 0
      : values.reduce((sum, value) => sum + value, 0) / values.length;

  const correctAnswers = results.filter((result) => result.isCorrect).length;

  const answerableResults = results.filter(
    (_, index) => (cases[index]?.expectedFacts.length ?? 0) > 0,
  );

  return {
    totalCases: results.length,
    correctAnswers,
    incorrectAnswers: results.length - correctAnswers,

    answerAccuracy: results.length === 0 ? 0 : correctAnswers / results.length,

    factCoverage: average(
      answerableResults.map((result) => result.factCoverage),
    ),

    abstentionAccuracy:
      cases.length === 0
        ? 0
        : average(
            cases.map((evaluationCase, index) =>
              results[index]?.abstained === evaluationCase.shouldAbstain
                ? 1
                : 0,
            ),
          ),

    results,
  };
}
