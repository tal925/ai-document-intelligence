import { describe, expect, it } from "vitest";
import { isNoAnswer, NO_ANSWER_TEXT } from "./noAnswer.js";

describe("isNoAnswer", () => {
  it.each([
    NO_ANSWER_TEXT,
    `"${NO_ANSWER_TEXT}"`,
    `${NO_ANSWER_TEXT}\n`,
    NO_ANSWER_TEXT.slice(0, -1),
  ])("should recognize %j", (answer) => {
    expect(isNoAnswer(answer)).toBe(true);
  });

  it.each(["", "יומיים בשבוע.", `${NO_ANSWER_TEXT} המשרד פתוח ביום ראשון.`])(
    "should not match %j",
    (answer) => {
      expect(isNoAnswer(answer)).toBe(false);
    },
  );
});
