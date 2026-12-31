import { describe, expect, it } from "vitest";
import { chunkDocument, chunkText, joinChunks } from "./chunkingService.js";
import { buildDocument } from "./documentSections.js";

describe("chunkDocument", () => {
  it("should split like chunkText and add page numbers", () => {
    const document = buildDocument([
      { text: "one two", page: 1 },
      { text: "three four", page: 2 },
    ]);
    const chunks = chunkDocument(document, 13, 0);

    expect(chunks.map(({ index, content }) => ({ index, content }))).toEqual(
      chunkText(document.text, 13, 0),
    );
    expect(chunkDocument(document)).toEqual([
      { index: 0, content: "one two\n\nthree four", page: 1, lastPage: 2 },
    ]);
  });

  it("should locate repeated text in the correct page", () => {
    const chunks = chunkDocument(
      buildDocument([
        { text: "same", page: 1 },
        { text: "same", page: 2 },
        { text: "same", page: 5 },
      ]),
      6,
      0,
    );

    expect(chunks.map(({ page }) => page)).toEqual([1, 2, 5]);
  });

  it("should list every heading in the chunk once", () => {
    const chunks = chunkDocument(
      buildDocument([
        { text: "Introduction" },
        { text: "# A", heading: "A" },
        { text: "# B\nA much longer section", heading: "B" },
        { text: "# A", heading: "A" },
      ]),
    );

    expect(chunks).toHaveLength(1);
    expect(chunks[0]?.heading).toBe("A, B");
  });

  it("should not add a location when it is unknown", () => {
    expect(chunkDocument(buildDocument([{ text: "Hello" }]))).toEqual([
      { index: 0, content: "Hello" },
    ]);
  });
});

describe("joinChunks", () => {
  it.each([
    [
      "words",
      Array.from({ length: 12_000 }, (_, i) => `word${i}`).join(" "),
    ],
    ["Hebrew lines", "שורה ראשונה במסמך\nשורה שנייה במסמך\n\n".repeat(100).trim()],
    [
      "text without spaces",
      Array.from({ length: 900 }, (_, i) => `x${i}`).join(""),
    ],
  ])("should rebuild the original text from chunks of %s", (_name, text) => {
    const chunks = chunkText(text);

    expect(chunks.length).toBeGreaterThan(1);
    expect(joinChunks(chunks)).toBe(text);
  });

  it("should not remove a single matching letter between chunks", () => {
    expect(
      joinChunks([
        { index: 0, content: "data" },
        { index: 1, content: "analysis" },
      ]),
    ).toBe("data\nanalysis");
  });

  it("should return empty text when there are no chunks", () => {
    expect(joinChunks([])).toBe("");
  });
});

describe("chunkText", () => {
  it("should split text into chunks", () => {
    const result = chunkText("abcdefghij", 4, 1);

    expect(result.map((chunk) => chunk.content)).toEqual([
      "abcd",
      "defg",
      "ghij",
    ]);
  });

  it("should return an empty array for empty text", () => {
    expect(chunkText("   ")).toEqual([]);
  });

  it("should return one chunk for short text", () => {
    expect(chunkText("Hello world")).toEqual([
      { index: 0, content: "Hello world" },
    ]);
  });

  it("should reject invalid configuration", () => {
    expect(() => chunkText("hello", 10, 10)).toThrow(
      "Invalid chunk size or overlap",
    );
  });

  it("should preserve sequential chunk indexes", () => {
    const result = chunkText("abcdefghij", 4, 1);

    expect(result.map((chunk) => chunk.index)).toEqual([0, 1, 2]);
  });

  it("should preserve word boundaries when possible", () => {
    const result = chunkText("one two three four five six", 12, 3);

    expect(result.every((chunk) => !chunk.content.startsWith(" "))).toBe(true);
    expect(result.every((chunk) => !chunk.content.endsWith(" "))).toBe(true);
  });

  it("should preserve the complete document content across chunks", () => {
    const text = "one two three four five six seven eight nine ten";
    const result = chunkText(text, 15, 5);

    for (const word of text.split(" ")) {
      expect(result.some((chunk) => chunk.content.includes(word))).toBe(true);
    }
  });

  it("should preserve overlap between consecutive chunks", () => {
    const result = chunkText(
      "one two three four five six seven eight nine ten",
      15,
      5,
    );

    expect(result).toHaveLength(5);
    expect(result[0]?.content).toContain("three");
    expect(result[1]?.content).toContain("three");
    expect(result[1]?.content).toContain("five");
    expect(result[2]?.content).toContain("five");
  });
});
