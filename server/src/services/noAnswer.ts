export const NO_ANSWER_TEXT = "אין מספיק מידע במסמך כדי לענות על השאלה.";

function simplify(text: string): string {
  return text.replace(/["'״.\s]+/g, " ").trim();
}

export function isNoAnswer(answer: string): boolean {
  return simplify(answer) === simplify(NO_ANSWER_TEXT);
}
