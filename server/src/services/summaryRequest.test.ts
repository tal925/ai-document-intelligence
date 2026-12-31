import { describe, expect, it } from "vitest";
import { isSummaryRequest } from "./summaryRequest.js";

describe("isSummaryRequest", () => {
  it.each([
    "תעשה לי סיכום",
    "תסכם לי את המסמך",
    "תסכמי את המסמך בבקשה",
    "סיכום",
    "אפשר לקבל סיכום קצר של הקובץ?",
    "אני רוצה תקציר של המסמך",
    "תקרא את המסמך ותסכם לי",
    "מה כתוב במסמך?",
    "מה כתוב במסמך הזה",
    "מה יש במסמך",
    "על מה המסמך?",
    "על מה מדבר המסמך?",
    "במה עוסק המסמך?",
    "ספר לי על המסמך",
    "מה התוכן של הקובץ?",
    "מהם הנושאים המרכזיים במסמך?",
    "Summarize this document",
    "Can you give me a short summary, please?",
    "TL;DR",
    "What is this document about?",
    "What does the document say?",
    "What's in this file?",
    "What are the main points in this document?",
  ])("recognizes a request about the whole document: %s", (question) => {
    expect(isSummaryRequest(question)).toBe(true);
  });

  it.each([
    "תסכם את סעיף החופשות",
    "מה כתוב במסמך על חופשות?",
    "האם יש סיכום במסמך?",
    "מי כתב את המסמך?",
    "מה שם המסמך?",
    "מה כתוב?",
    "כמה עמודים יש במסמך?",
    "Summarize the cancellation terms",
    "What does the document say about backups?",
    "Who wrote this document?",
    "What is the document number?",
    "???",
  ])("leaves a specific question for the regular search: %s", (question) => {
    expect(isSummaryRequest(question)).toBe(false);
  });
});
