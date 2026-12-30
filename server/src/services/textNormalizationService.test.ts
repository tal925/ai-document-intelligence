import { describe, expect, it } from "vitest";
import { normalizeText } from "./textNormalizationService.js";

describe("normalizeText", () => {
  it.each([
    ["Windows and old Mac line endings", "one\r\ntwo\rthree", "one\ntwo\nthree"],
    ["repeated spaces and tabs", "one  two\t\tthree\u00a0four", "one two three four"],
    ["repeated spaces in Hebrew", "שלום   עולם  טוב", "שלום עולם טוב"],
    ["spaces at the end of a line", "one  \ntwo\t", "one\ntwo"],
    ["extra blank lines", "one\n\n \n\t\n\ntwo", "one\n\ntwo"],
    ["whitespace only", " \r\n\t ", ""],
  ])("should clean %s", (_name, input, expected) => {
    expect(normalizeText(input)).toBe(expected);
  });

  it("should keep headings, line order, and list indentation", () => {
    const text = "# כותרת\n\n## Section\n- one\n  - nested\n- two";

    expect(normalizeText(text)).toBe(text);
  });
});
