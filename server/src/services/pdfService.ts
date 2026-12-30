import {
  PDFParse,
  InvalidPDFException,
  FormatError,
  PasswordException,
} from "pdf-parse";
import { buildDocument, type ExtractedDocument } from "./documentSections.js";

// Extract text from a PDF buffer
export async function extractTextFromPdf(
  buffer: Buffer,
): Promise<ExtractedDocument> {
  // Validate the PDF file signature before parsing.
  if (
    buffer.length < 5 ||
    buffer.subarray(0, 5).toString("ascii") !== "%PDF-"
  ) {
    throw new Error("Invalid PDF file");
  }

  const parser = new PDFParse({ data: buffer });

  try {
    // Disable page markers such as "-- 1 of 1 --", which would otherwise
    // be treated as document text.
    const result = await parser.getText({ pageJoiner: "" });
    const document = buildDocument(
      result.pages.map(({ text, num }) => ({ text, page: num })),
    );

    // Reject PDFs that contain no extractable text
    if (!document.text) {
      throw new Error("No extractable text found in file");
    }

    return document;
  } catch (error) {
    if (
      error instanceof InvalidPDFException ||
      error instanceof FormatError ||
      error instanceof PasswordException
    ) {
      throw new Error("Invalid PDF file", { cause: error });
    }

    // Preserve unexpected errors so they can be handled as server errors.
    throw error;
  } finally {
    // Release parser resources
    await parser.destroy();
  }
}
