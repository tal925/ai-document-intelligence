import { describe, expect, it } from "vitest";
import { chunkDocument } from "./chunkingService.js";
import { buildDocument, MAX_DOCUMENT_TEXT_LENGTH } from "./documentSections.js";
import { extractTextFromFile } from "./documentTextService.js";
import { createXlsx, dateCell, textCell } from "./fixtures/createXlsx.js";
import { tableToSections } from "./tableService.js";

const readCsv = (content: string | Buffer) =>
  extractTextFromFile(Buffer.from(content), "csv");

describe("CSV files", () => {
  it("should add column names and keep the original row numbers", async () => {
    const { sections } = await readCsv(
      '\uFEFFשם,מחלקה,הערה\r\n\r\nדנה,"כספים, שכר","שורה 1\nשורה 2"\r\nיעל,,\r\n',
    );

    expect(sections).toMatchObject([
      { text: "שם: דנה | מחלקה: כספים, שכר | הערה: שורה 1 שורה 2", row: 3 },
      { text: "שם: יעל", row: 4 },
    ]);
  });

  it.each([",", ";", "\t"])("should detect the delimiter %j", async (mark) => {
    const { text } = await readCsv(`"a,;b"${mark}c\n1${mark}2`);

    expect(text).toBe("a,;b: 1 | c: 2");
  });

  it("should keep quotation marks inside Hebrew words", async () => {
    const { text } = await readCsv('שם,ת"ז,חברה\nדנה,123,אלפא בע"מ');

    expect(text).toBe('שם: דנה | ת"ז: 123 | חברה: אלפא בע"מ');
  });

  it("should detect the delimiter after a line break in a column name", async () => {
    const { text } = await readCsv('"first\nname, title";city\nDana;Haifa');

    expect(text).toBe("first name, title: Dana | city: Haifa");
  });

  it("should use the delimiter line that Excel adds", async () => {
    const { sections } = await readCsv("sep=;\r\nname;city\r\nDana;Haifa");

    expect(sections).toMatchObject([
      { text: "name: Dana | city: Haifa", row: 2 },
    ]);
  });

  it("should read Hebrew saved as windows-1255", async () => {
    const { text } = await readCsv(
      Buffer.from([0xf9, 0xed, 0x0a, 0xe3, 0xf0, 0xe4]),
    );

    expect(text).toBe("שם: דנה");
  });

  it("should keep cells without a column name", async () => {
    const { text } = await readCsv("name\nDana,extra");

    expect(text).toBe("name: Dana | extra");
  });

  it("should keep a table that has only one row", async () => {
    const { text } = await readCsv("name,city");

    expect(text).toBe("name | city");
  });

  it.each([
    ["an open quote", 'a,b\n"1,2'],
    ["binary content", "a,b\n\0\0"],
  ])("should reject a file with %s", async (_name, content) => {
    await expect(readCsv(content)).rejects.toThrow("Invalid CSV file");
  });

  it.each([
    ["many rows", "a\n" + "1\n".repeat(500_000)],
    ["a long column name", `${"a".repeat(60_000)}\n${"1\n".repeat(1_000)}`],
  ])("should stop reading a table with %s", async (_name, content) => {
    const { text } = await readCsv(content);

    expect(text.length).toBeGreaterThan(MAX_DOCUMENT_TEXT_LENGTH);
    expect(text.length).toBeLessThan(MAX_DOCUMENT_TEXT_LENGTH * 6);
  });

  it("should reject a file without content", async () => {
    await expect(readCsv(",,\n\n , \n")).rejects.toThrow(
      "No extractable text found in file",
    );
  });
});

describe("XLSX files", () => {
  it("should read every sheet with its own column names", async () => {
    const buffer = await createXlsx([
      {
        name: "עובדים",
        rows: `<row r="2">${textCell("A2", "שם")}${textCell("B2", "התחלה")}</row><row r="4">${textCell("A4", "דנה")}${dateCell("B4", 45000)}</row>`,
      },
      {
        name: "Cities",
        rows: `<row r="1">${textCell("A1", "city")}</row><row r="2">${textCell("A2", "Haifa")}</row>`,
      },
    ]);

    const { sections } = await extractTextFromFile(buffer, "xlsx");

    expect(sections).toMatchObject([
      { text: "שם: דנה | התחלה: 2023-03-15", sheet: "עובדים", row: 4 },
      { text: "city: Haifa", sheet: "Cities", row: 2 },
    ]);
  });

  it("should reject a damaged file", async () => {
    await expect(
      extractTextFromFile(Buffer.from("not a workbook"), "xlsx"),
    ).rejects.toThrow("Invalid XLSX file");
  });

  it("should keep the time of a date cell", () => {
    const [section] = tableToSections([
      { row: 1, cells: [new Date("2026-01-02T08:30:00.000Z")] },
    ]);

    expect(section?.text).toBe("2026-01-02 08:30:00");
  });
});

describe("table locations", () => {
  it("should give each chunk its row range", () => {
    const document = buildDocument(
      [2, 3, 7].map((row) => ({ text: `row ${row}`, row })),
    );

    expect(chunkDocument(document)).toEqual([
      { index: 0, content: "row 2\n\nrow 3\n\nrow 7", row: 2, lastRow: 7 },
    ]);
  });

  it("should use only the rows of the sheet that covers most of the chunk", () => {
    const [chunk] = chunkDocument(
      buildDocument([
        { text: "a longer single row", sheet: "First", row: 90 },
        { text: "second sheet", sheet: "Second", row: 2 },
        { text: "second sheet", sheet: "Second", row: 3 },
      ]),
    );

    expect(chunk).toMatchObject({ sheet: "Second", row: 2, lastRow: 3 });
  });
});
