import JSZip from "jszip";
import { describe, expect, it } from "vitest";
import { createXlsx, dateCell, textCell } from "./fixtures/createXlsx.js";
import { readXlsxSheets } from "./xlsxService.js";

describe("readXlsxSheets", () => {
  it("should read all sheets and keep the original row numbers", async () => {
    const buffer = await createXlsx([
      {
        name: "עובדים",
        rows: `<row r="2">${textCell("A2", "שם")}${textCell("B2", "תאריך")}${textCell("C2", "ימים")}</row><row r="5">${textCell("A5", "דנה")}${dateCell("B5", 45000)}<c r="C5"><f>10+10</f><v>20</v></c></row>`,
      },
      { name: "Empty", rows: "" },
    ]);

    await expect(readXlsxSheets(buffer)).resolves.toEqual([
      {
        sheet: "עובדים",
        rows: [
          { row: 2, cells: ["שם", "תאריך", "ימים"] },
          { row: 5, cells: ["דנה", new Date("2023-03-15T00:00:00.000Z"), 20] },
        ],
      },
      { sheet: "Empty", rows: [] },
    ]);
  });

  it("should reject a small file that needs too much memory", async () => {
    const buffer = await createXlsx([
      {
        name: "Huge",
        rows: `<row r="1">${textCell("A1", "x")}</row><row r="1048576">${textCell("XFD1048576", "x")}</row>`,
      },
    ]);

    expect(buffer.length).toBeLessThan(5_000);
    await expect(readXlsxSheets(buffer)).rejects.toThrow();
  }, 20_000);

  it("should reject a ZIP archive without a workbook", async () => {
    const zip = new JSZip();
    zip.file("word/document.xml", "<document/>");

    await expect(
      readXlsxSheets(await zip.generateAsync({ type: "nodebuffer" })),
    ).rejects.toThrow("Invalid ZIP archive");
  });

  it("should reject a damaged workbook", async () => {
    const zip = new JSZip();
    zip.file("xl/workbook.xml", "not xml");

    await expect(
      readXlsxSheets(await zip.generateAsync({ type: "nodebuffer" })),
    ).rejects.toThrow();
  });
});
