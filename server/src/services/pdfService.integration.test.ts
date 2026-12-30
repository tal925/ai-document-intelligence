import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import { createApp } from "../app.js";
import { e2eAiServices } from "./e2eAiServices.js";
import { extractTextFromPdf } from "./pdfService.js";

// Keep these tests away from the real document storage.
vi.mock("./documentStore.js", () => ({}));

// Build a small valid PDF. A page with an empty string has no text,
// like a scanned page.
function createPdf(pages: string[]): Buffer {
  const pageIds = pages.map((_, index) => 4 + index * 2);
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pages.length} >>`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];

  pages.forEach((text, index) => {
    const content = text
      ? `BT /F1 12 Tf 50 700 Td (${text}) Tj ET`
      : "50 50 100 100 re f";

    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents ${pageIds[index]! + 1} 0 R >>`,
      `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    );
  });

  let pdf = "%PDF-1.4\n";
  const offsets = objects.map((object, index) => {
    const offset = pdf.length;
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
    return offset;
  });
  const xrefOffset = pdf.length;

  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  pdf += offsets
    .map((offset) => `${String(offset).padStart(10, "0")} 00000 n \n`)
    .join("");
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;

  return Buffer.from(pdf, "latin1");
}

describe("PDF extraction with real PDF files", () => {
  it.each([1, 3])(
    "should reject a PDF with %i pages and no text",
    async (pageCount) => {
      const pdf = createPdf(Array<string>(pageCount).fill(""));

      await expect(extractTextFromPdf(pdf)).rejects.toThrow(
        "No extractable text found in file",
      );
    },
  );

  it("should keep page text separated and without page markers", async () => {
    const { text } = await extractTextFromPdf(
      createPdf(["First page", "Second page"]),
    );

    expect(text).toMatch(/^First page\s+Second page$/);
  });

  it("should accept a PDF when only some pages contain text", async () => {
    const { text } = await extractTextFromPdf(createPdf(["", "Only text"]));

    expect(text).toBe("Only text");
  });

  it("should keep the original page numbers when a page is empty", async () => {
    const { sections } = await extractTextFromPdf(
      createPdf(["First page", "", "Third page"]),
    );

    expect(sections).toEqual([
      { text: "First page", page: 1, start: 0 },
      { text: "Third page", page: 3, start: 12 },
    ]);
  });

  it.each([
    [["", "Vacation"], { content: "Vacation", page: 2 }],
    [
      ["Work", "", "Vacation"],
      { content: "Work\n\nVacation", page: 1, lastPage: 3 },
    ],
  ])(
    "should return the correct page with search results for %j",
    async (pages, expected) => {
      const response = await request(createApp(e2eAiServices))
        .post("/api/documents/search")
        .field("query", "vacation")
        .attach("file", createPdf(pages), {
          filename: "policy.pdf",
          contentType: "application/pdf",
        });

      expect(response.status).toBe(200);
      expect(response.body.results).toEqual([
        { index: 0, ...expected, score: 0.99 },
      ]);
    },
  );

  it("should return 400 when a PDF without text is uploaded", async () => {
    const response = await request(createApp(e2eAiServices))
      .post("/api/documents/upload")
      .attach("file", createPdf([""]), {
        filename: "scanned.pdf",
        contentType: "application/pdf",
      });

    expect(response.status).toBe(400);
    expect(response.body.success).toBe(false);
  });
});
