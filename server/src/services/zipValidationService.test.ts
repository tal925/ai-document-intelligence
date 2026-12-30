import JSZip from "jszip";
import { describe, expect, it } from "vitest";
import { validateZipArchive } from "./zipValidationService.js";

function createZip(files: Record<string, string>): Promise<Buffer> {
  const zip = new JSZip();

  for (const [name, content] of Object.entries(files)) {
    zip.file(name, content);
  }

  return zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
}

const workbook = { "xl/workbook.xml": "<workbook/>" };

describe("validateZipArchive for XLSX", () => {
  it("should accept an archive with a workbook", async () => {
    await expect(
      validateZipArchive(await createZip(workbook), "xl/workbook.xml"),
    ).resolves.toBeUndefined();
  });

  it.each([
    ["no workbook", { "word/document.xml": "<document/>" }],
    ["a path outside the archive", { ...workbook, "../evil.xml": "x" }],
    [
      "duplicate names that differ only in case",
      { ...workbook, "XL/Workbook.xml": "x" },
    ],
    [
      "more than 100 entries",
      {
        ...workbook,
        ...Object.fromEntries(
          Array.from({ length: 100 }, (_, i) => [`${i}.xml`, "x"]),
        ),
      },
    ],
    [
      "a small file that expands to more than 10 MB",
      {
        ...workbook,
        "xl/worksheets/sheet1.xml": "A".repeat(10 * 1024 * 1024 + 1),
      },
    ],
    [
      "more than 20 MB in total",
      {
        ...workbook,
        "a.xml": "A".repeat(8 * 1024 * 1024),
        "b.xml": "B".repeat(8 * 1024 * 1024),
        "c.xml": "C".repeat(8 * 1024 * 1024),
      },
    ],
  ])("should reject an archive with %s", async (_name, files) => {
    await expect(
      validateZipArchive(await createZip(files), "xl/workbook.xml"),
    ).rejects.toThrow();
  });

  it("should reject a file that is not a ZIP archive", async () => {
    await expect(
      validateZipArchive(Buffer.from("not a zip"), "xl/workbook.xml"),
    ).rejects.toThrow();
  });
});
