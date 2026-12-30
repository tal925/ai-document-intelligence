import {
  PDFParse,
  InvalidPDFException,
  FormatError,
  PasswordException,
} from "pdf-parse";
import { buildDocument, type ExtractedDocument } from "./documentSections.js";

export async function extractTextFromPdf(
  buffer: Buffer,
): Promise<ExtractedDocument> {
  if (
    buffer.length < 5 ||
    buffer.subarray(0, 5).toString("ascii") !== "%PDF-"
  ) {
    throw new Error("Invalid PDF file");
  }

  const parser = new PDFParse({ data: buffer });

  try {
    const result = await parser.getText({ pageJoiner: "" });
    const document = buildDocument(
      result.pages.map(({ text, num }) => ({ text, page: num })),
    );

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

    throw error;
  } finally {
    await parser.destroy();
  }
}
