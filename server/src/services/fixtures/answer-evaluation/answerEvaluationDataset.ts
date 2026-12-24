import { evaluationCases } from "../retrieval-evaluation/retrievalEvaluationDataset.js";

const expectedFactsByCaseId = {
  "remote-work-days": ["יומיים בשבוע"],
  "remote-work-alternative": ["יומיים בשבוע"],
  "remote-work-hebrew": ["יומיים בשבוע"],
  "remote-work-and-approval": ["יומיים בשבוע", "המנהל הישיר"],
  "office-hours": ["9:00", "17:00"],
  "office-days-and-hours": ["ראשון עד חמישי", "9:00", "17:00"],
  "vacation-requests": ["חמישה ימי עסקים"],
  "vacation-approval": ["המנהל הישיר"],
  "attendance-reports": ["ימי עבודה", "שעות העבודה", "היעדרויות"],
  "attendance-corrections": ["בקשה", "הסבר", "מנהל", "לבדוק", "לאשר"],
  "attendance-process-combined": [
    "ימי עבודה",
    "שעות העבודה",
    "היעדרויות",
    "בקשה",
    "מנהל",
  ],
  "support-hours": ["8:00", "18:00", "ראשון עד חמישי"],
  "support-escalation": ["צוות ה-IT"],
  "salary-payment": ["יום העבודה האחרון", "החודש"],
  onboarding: ["השבוע הראשון", "הדרכת אבטחה", "מערכות החברה"],
  "remote-security": ["אימות רב-שלבי", "סיסמאות"],
  "it-support": ["מוקד התמיכה הפנימי"],
  "password-sharing": ["אין לשתף סיסמאות"],
  "salary-amount": [],
  "remote-work-approval-only": ["המנהל הישיר"],
  "support-weekend": ["ראשון עד חמישי"],
  "unsupported-benefits": [],
  "unsupported-office-location": [],
} satisfies Record<string, string[]>;

const expectedFactAliasesByCaseId: Record<string, Record<string, string[]>> = {
  "attendance-corrections": {
    לאשר: ["ולאשר"],
  },
};

export interface AnswerEvaluationDatasetCase {
  id: string;
  question: string;
  expectedFacts: string[];
  shouldAbstain: boolean;
  expectedFactAliases?: Record<string, string[]>;
}

export const answerEvaluationCases: AnswerEvaluationDatasetCase[] =
  evaluationCases.map((evaluationCase) => {
    const expectedFactAliases = expectedFactAliasesByCaseId[evaluationCase.id];

    return {
      id: evaluationCase.id,
      question: evaluationCase.question,
      expectedFacts:
        expectedFactsByCaseId[
          evaluationCase.id as keyof typeof expectedFactsByCaseId
        ],
      shouldAbstain: evaluationCase.relevantChunkIndexes.length === 0,
      ...(expectedFactAliases ? { expectedFactAliases } : {}),
    };
  });
