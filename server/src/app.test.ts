import { describe, it, expect, vi, beforeEach } from "vitest";
import express from "express";
import request from "supertest";
import { createApp, handleUnhandledError } from "./app.js";
import { summarizeDocument, answerQuestion } from "./services/geminiService.js";
import { extractTextFromPdf } from "./services/pdfService.js";
import { chunkDocument } from "./services/chunkingService.js";
import { buildDocument } from "./services/documentSections.js";
import {
  prepareChunks,
  semanticSearch,
  semanticSearchPrepared,
} from "./services/semanticSearchService.js";
import {
  createDocument,
  completeDocument,
  getDocumentDetails,
  getDocumentStatus,
  setDocumentStatus,
  replaceDocument,
  getDocument,
  listDocuments,
  deleteDocument,
  addQuestionToHistory,
  getDocumentHistory,
} from "./services/documentStore.js";
import { extractTextFromFile } from "./services/documentTextService.js";

vi.mock("./services/geminiService.js", () => ({
  summarizeDocument: vi.fn(),
  answerQuestion: vi.fn(),
}));

vi.mock("./services/pdfService.js", () => ({
  extractTextFromPdf: vi.fn(),
}));

vi.mock("./services/chunkingService.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./services/chunkingService.js")>()),
  chunkDocument: vi.fn(),
}));

vi.mock("./services/semanticSearchService.js", () => ({
  semanticSearch: vi.fn(),
  prepareChunks: vi.fn(),
  semanticSearchPrepared: vi.fn(),
}));

vi.mock("./services/documentStore.js", () => ({
  createDocument: vi.fn(),
  completeDocument: vi.fn(),
  getDocumentDetails: vi.fn(),
  getDocumentStatus: vi.fn(),
  setDocumentStatus: vi.fn(),
  replaceDocument: vi.fn(),
  getDocument: vi.fn(),
  listDocuments: vi.fn(),
  deleteDocument: vi.fn(),
  addQuestionToHistory: vi.fn(),
  getDocumentHistory: vi.fn(),
}));

vi.mock("./services/documentTextService.js", () => ({
  extractTextFromFile: vi.fn(),
}));

const app = createApp(undefined, 1_000);

const textDocument = (text: string) => buildDocument([{ text }]);

beforeEach(() => {
  vi.resetAllMocks();

  vi.mocked(chunkDocument).mockImplementation(({ text }) => [
    { index: 0, content: text },
  ]);

  vi.mocked(getDocument).mockReturnValue(undefined);
  vi.mocked(getDocumentStatus).mockReturnValue("completed");
  vi.mocked(completeDocument).mockReturnValue(true);
});

const documentDetails = {
  id: "document-123",
  fileName: "report.pdf",
  fileType: "pdf",
  status: "completed" as const,
  size: 1234,
  text: "Full document text",
  createdAt: "2026-10-26T10:00:00.000Z",
  updatedAt: "2026-10-26T10:00:00.000Z",
};

describe("GET /api/documents/:documentId", () => {
  it("should return the document details without the full text", async () => {
    vi.mocked(getDocumentDetails).mockReturnValue(documentDetails);

    const response = await request(app).get("/api/documents/document-123");

    const { text: _text, ...document } = documentDetails;
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ success: true, document });
    expect(getDocumentDetails).toHaveBeenCalledWith("document-123");
  });

  it("should return 404 when the document does not exist", async () => {
    const response = await request(app).get("/api/documents/missing");

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      success: false,
      error: "Document not found",
    });
  });

  it("should return 500 when reading the document fails", async () => {
    vi.mocked(getDocumentDetails).mockImplementation(() => {
      throw new Error("Storage unavailable");
    });

    const response = await request(app).get("/api/documents/document-123");

    expect(response.status).toBe(500);
    expect(response.body).toEqual({
      success: false,
      error: "Failed to retrieve document",
    });
  });
});

describe("POST /api/documents/:documentId/summary", () => {
  const summaryUrl = "/api/documents/document-123/summary";

  it("should summarize the saved text", async () => {
    vi.mocked(getDocumentDetails).mockReturnValue(documentDetails);
    vi.mocked(summarizeDocument).mockResolvedValue("Short summary");

    const response = await request(app).post(summaryUrl);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      success: true,
      documentId: "document-123",
      summary: "Short summary",
    });
    expect(summarizeDocument).toHaveBeenCalledWith("Full document text");
  });

  it("should summarize the chunks of an older document without text", async () => {
    vi.mocked(getDocumentDetails).mockReturnValue({
      ...documentDetails,
      text: null,
    });
    vi.mocked(getDocument).mockReturnValue([
      { index: 0, content: "First", embedding: [0.1] },
      { index: 1, content: "Second", embedding: [0.2] },
    ]);
    vi.mocked(summarizeDocument).mockResolvedValue("Short summary");

    const response = await request(app).post(summaryUrl);

    expect(response.status).toBe(200);
    expect(summarizeDocument).toHaveBeenCalledWith("First\nSecond");
  });

  it("should return 404 when the document does not exist", async () => {
    const response = await request(app).post(summaryUrl);

    expect(response.status).toBe(404);
    expect(summarizeDocument).not.toHaveBeenCalled();
  });

  it.each(["pending", "processing", "failed"] as const)(
    "should return 409 when the status is %s",
    async (status) => {
      vi.mocked(getDocumentDetails).mockReturnValue({
        ...documentDetails,
        status,
      });

      const response = await request(app).post(summaryUrl);

      expect(response.status).toBe(409);
      expect(response.body.code).toBe("DOCUMENT_NOT_READY");
      expect(summarizeDocument).not.toHaveBeenCalled();
    },
  );

  it("should return 413 when the text is too long", async () => {
    vi.mocked(getDocumentDetails).mockReturnValue({
      ...documentDetails,
      text: "a".repeat(100_001),
    });

    const response = await request(app).post(summaryUrl);

    expect(response.status).toBe(413);
    expect(response.body.code).toBe("TEXT_TOO_LONG");
    expect(summarizeDocument).not.toHaveBeenCalled();
  });

  it("should return 503 when the AI service quota is exceeded", async () => {
    vi.mocked(getDocumentDetails).mockReturnValue(documentDetails);
    vi.mocked(summarizeDocument).mockRejectedValue({ status: 429 });

    const response = await request(app).post(summaryUrl);

    expect(response.status).toBe(503);
    expect(response.body.code).toBe("AI_QUOTA_EXCEEDED");
  });

  it("should apply the rate limit", async () => {
    const limitedApp = createApp(undefined, 1);

    await request(limitedApp).post(summaryUrl);
    const response = await request(limitedApp).post(summaryUrl);

    expect(response.status).toBe(429);
  });
});

describe("Documents that are not ready", () => {
  it.each([
    ["ask", "pending"],
    ["ask", "processing"],
    ["ask", "failed"],
    ["search", "pending"],
    ["search", "processing"],
    ["search", "failed"],
  ] as const)(
    "should return 409 from /%s when the status is %s",
    async (route, status) => {
      vi.mocked(getDocument).mockReturnValue([]);
      vi.mocked(getDocumentStatus).mockReturnValue(status);

      const response = await request(app)
        .post(`/api/documents/${route}`)
        .send({ documentId: "document-123", question: "Test", query: "Test" });

      expect(response.status).toBe(409);
      expect(response.body).toEqual({
        success: false,
        code: "DOCUMENT_NOT_READY",
        error: "Document is not ready to use",
      });
      expect(semanticSearchPrepared).not.toHaveBeenCalled();
    },
  );
});

describe("GET /api/health", () => {
  it("should return 200 and a success message", async () => {
    const response = await request(app).get("/api/health");

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      success: true,
      message: "Server is running",
    });
  });
});

describe("GET /api/documents", () => {
  it("should return the list of stored documents", async () => {
    const documents = [
      {
        id: "document-123",
        fileName: "report.pdf",
        fileType: "pdf",
        status: "completed" as const,
        size: 1234,
        createdAt: "2026-10-26T10:00:00.000Z",
        updatedAt: "2026-10-26T10:00:00.000Z",
      },
    ];

    vi.mocked(listDocuments).mockReturnValue(documents);

    const response = await request(app).get("/api/documents");

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      success: true,
      documents,
    });
    expect(listDocuments).toHaveBeenCalledOnce();
  });

  it("should return 500 when listing documents fails", async () => {
    vi.mocked(listDocuments).mockImplementation(() => {
      throw new Error("Storage unavailable");
    });

    const response = await request(app).get("/api/documents");

    expect(response.status).toBe(500);
    expect(response.body).toEqual({
      success: false,
      error: "Failed to list documents",
    });
  });
});

describe("GET /api/documents/:documentId/history", () => {
  it("should return the question history of a document", async () => {
    const history = [
      {
        id: "question-123",
        question: "What is this document about?",
        answer: "The document is about AI.",
        sources: [
          {
            index: 0,
            content: "AI is a field of computer science.",
            score: 0.9,
          },
        ],
        createdAt: "2026-12-16T10:00:00.000Z",
      },
    ];

    vi.mocked(getDocumentHistory).mockReturnValue(history);

    const response = await request(app).get(
      "/api/documents/document-123/history",
    );

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      success: true,
      history,
    });
    expect(getDocumentHistory).toHaveBeenCalledWith("document-123");
  });

  describe("GET /api/documents/:documentId/history", () => {
    it("should return the question history of a document", async () => {
      const history = [
        {
          id: "question-123",
          question: "What is this document about?",
          answer: "The document is about AI.",
          sources: [
            {
              index: 0,
              content: "AI is a field of computer science.",
              score: 0.9,
            },
          ],
          createdAt: "2026-12-16T10:00:00.000Z",
        },
      ];

      vi.mocked(getDocumentHistory).mockReturnValue(history);

      const response = await request(app).get(
        "/api/documents/document-123/history",
      );

      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        success: true,
        history,
      });
      expect(getDocumentHistory).toHaveBeenCalledWith("document-123");
    });

    it("should return 404 when the document does not exist", async () => {
      vi.mocked(getDocumentHistory).mockReturnValue(undefined);

      const response = await request(app).get(
        "/api/documents/unknown-document/history",
      );

      expect(response.status).toBe(404);
      expect(response.body).toEqual({
        success: false,
        error: "Document not found",
      });
    });
  });
});

describe("DELETE /api/documents/:documentId", () => {
  it("should delete an existing document", async () => {
    vi.mocked(deleteDocument).mockReturnValue(true);

    const response = await request(app).delete("/api/documents/document-123");

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      success: true,
      message: "Document deleted successfully",
    });
    expect(deleteDocument).toHaveBeenCalledWith("document-123");
  });

  it("should return 404 when the document does not exist", async () => {
    vi.mocked(deleteDocument).mockReturnValue(false);

    const response = await request(app).delete(
      "/api/documents/unknown-document-id",
    );

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      success: false,
      error: "Document not found",
    });
    expect(deleteDocument).toHaveBeenCalledWith("unknown-document-id");
  });

  it("should return 500 when document deletion fails", async () => {
    vi.mocked(deleteDocument).mockImplementation(() => {
      throw new Error("Storage unavailable");
    });

    const response = await request(app).delete("/api/documents/document-123");

    expect(response.status).toBe(500);
    expect(response.body).toEqual({
      success: false,
      error: "Failed to delete document",
    });
  });
});

describe("POST /api/documents/summary", () => {
  it("should return 400 when content is empty", async () => {
    const response = await request(app)
      .post("/api/documents/summary")
      .send({ content: "   " });

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      success: false,
      error: "Content is required",
    });
  });

  it("should return 413 when summary content exceeds 100,000 characters", async () => {
    const response = await request(app)
      .post("/api/documents/summary")
      .send({ content: "a".repeat(100_001) });

    expect(response.status).toBe(413);
    expect(response.body).toEqual({
      success: false,
      code: "TEXT_TOO_LONG",
      error: "Summary text must not exceed 100,000 characters",
    });

    expect(summarizeDocument).not.toHaveBeenCalled();
  });

  it("should return 200 when summarization succeeds", async () => {
    vi.mocked(summarizeDocument).mockResolvedValue(
      "Summary line 1\nSummary line 2",
    );

    const response = await request(app)
      .post("/api/documents/summary")
      .send({ content: "A valid document" });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      success: true,
      summary: "Summary line 1\nSummary line 2",
    });

    expect(summarizeDocument).toHaveBeenCalledWith("A valid document");
  });

  it("should return 500 when summarization fails", async () => {
    vi.mocked(summarizeDocument).mockRejectedValue(
      new Error("Simulated Gemini failure"),
    );

    const response = await request(app)
      .post("/api/documents/summary")
      .send({ content: "A valid document" });

    expect(response.status).toBe(500);
    expect(response.body).toEqual({
      success: false,
      code: "INTERNAL_ERROR",
      error: "Failed to summarize document",
    });
  });

  it("should return 503 when the AI service quota is exceeded", async () => {
    vi.mocked(summarizeDocument).mockRejectedValue({
      status: 429,
    });

    const response = await request(app)
      .post("/api/documents/summary")
      .send({ content: "A valid document" });

    expect(response.status).toBe(503);
    expect(response.body).toEqual({
      success: false,
      code: "AI_QUOTA_EXCEEDED",
      error: "AI service quota exceeded. Please try again later.",
    });
  });

  it("should return 503 when the AI service is temporarily unavailable", async () => {
    vi.mocked(summarizeDocument).mockRejectedValue({
      status: 503,
    });

    const response = await request(app)
      .post("/api/documents/summary")
      .send({ content: "A valid document" });

    expect(response.status).toBe(503);
    expect(response.body).toEqual({
      success: false,
      code: "AI_UNAVAILABLE",
      error: "AI service is temporarily unavailable. Please try again later.",
    });
  });

  it.each([
    ["a lost connection", new TypeError("fetch failed")],
    ["a timeout", new DOMException("Aborted", "AbortError")],
  ])("should return 503 after %s to the AI service", async (_name, error) => {
    vi.mocked(summarizeDocument).mockRejectedValue(error);

    const response = await request(app)
      .post("/api/documents/summary")
      .send({ content: "A valid document" });

    expect(response.status).toBe(503);
    expect(response.body.code).toBe("AI_UNAVAILABLE");
  });

  it("should return 413 when the JSON request body exceeds 1 MB", async () => {
    const response = await request(app)
      .post("/api/documents/summary")
      .send({ content: "a".repeat(1_100_000) });

    expect(response.status).toBe(413);
    expect(response.body).toEqual({
      success: false,
      error: "Request body is too large",
    });
  });

  it("should return 400 when the request has no body", async () => {
    const response = await request(app).post("/api/documents/summary");

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      success: false,
      error: "Content is required",
    });
  });
});

describe("Central error handling", () => {
  it("should return a JSON error without internal details for malformed JSON", async () => {
    const response = await request(app)
      .post("/api/documents/summary")
      .set("Content-Type", "application/json")
      .send('{"content": ');

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      success: false,
      error: "Invalid JSON in request body",
    });
    expect(response.text).not.toMatch(/node_modules|<html|\bat /i);
  });

  it("should return a JSON error for a malformed URL", async () => {
    const response = await request(app).get("/api/documents/%E0%A4%A/history");

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      success: false,
      error: "Invalid request",
    });
  });

  it("should hide the details of unexpected errors", async () => {
    const consoleError = vi.spyOn(console, "error").mockReturnValue();
    const testApp = express();

    testApp.get("/fail", () => {
      throw new Error("Secret failure in C:/private/path");
    });
    testApp.use(handleUnhandledError);

    const response = await request(testApp).get("/fail");

    expect(response.status).toBe(500);
    expect(response.body).toEqual({
      success: false,
      code: "INTERNAL_ERROR",
      error: "Internal server error",
    });
    expect(response.text).not.toContain("private");
    consoleError.mockRestore();
  });
});

describe("POST /api/documents/upload", () => {
  it("should return 400 when no file is uploaded", async () => {
    const response = await request(app).post("/api/documents/upload");

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      success: false,
      error: "A document file is required",
    });
  });

  it("should return 413 when the uploaded file exceeds 5 MB", async () => {
    const largeFile = Buffer.alloc(5 * 1024 * 1024 + 1);

    const response = await request(app)
      .post("/api/documents/upload")
      .attach("file", largeFile, {
        filename: "large.txt",
        contentType: "text/plain",
      });

    expect(response.status).toBe(413);
    expect(response.body).toEqual({
      success: false,
      code: "FILE_TOO_LARGE",
      error: "File size must not exceed 5 MB",
    });
  });

  it("should return 400 when the file type is unsupported", async () => {
    const response = await request(app)
      .post("/api/documents/upload")
      .attach("file", Buffer.from("image content"), {
        filename: "document.png",
        contentType: "image/png",
      });

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      success: false,
      code: "UNSUPPORTED_FILE_TYPE",
      error: "Unsupported file type",
    });
  });

  it.each(["image/png", "application/json"])(
    "should reject a PDF file with an invalid MIME type: %s",
    async (contentType) => {
      const response = await request(app)
        .post("/api/documents/upload")
        .attach("file", Buffer.from("some content"), {
          filename: "document.pdf",
          contentType,
        });

      expect(response.status).toBe(400);
      expect(response.body).toEqual({
        success: false,
        code: "UNSUPPORTED_FILE_TYPE",
        error: "Unsupported file type",
      });

      expect(extractTextFromPdf).not.toHaveBeenCalled();
      expect(summarizeDocument).not.toHaveBeenCalled();
    },
  );

  it("should summarize a PDF successfully", async () => {
    vi.mocked(extractTextFromPdf).mockResolvedValue(
      textDocument("A valid PDF document"),
    );
    vi.mocked(summarizeDocument).mockResolvedValue("PDF summary");

    const response = await request(app)
      .post("/api/documents/upload")
      .attach("file", Buffer.from("fake PDF content"), {
        filename: "sample.pdf",
        contentType: "application/pdf",
      });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      success: true,
      summary: "PDF summary",
    });

    expect(extractTextFromPdf).toHaveBeenCalledOnce();
    expect(chunkDocument).toHaveBeenCalledWith(
      textDocument("A valid PDF document"),
    );
    expect(summarizeDocument).toHaveBeenCalledWith("A valid PDF document");
  });

  it("should summarize a TXT file successfully", async () => {
    vi.mocked(extractTextFromFile).mockResolvedValue(
      textDocument("Text file content"),
    );
    vi.mocked(summarizeDocument).mockResolvedValue("TXT summary");

    const fileBuffer = Buffer.from("Text file content");

    const response = await request(app)
      .post("/api/documents/upload")
      .attach("file", fileBuffer, {
        filename: "document.txt",
        contentType: "text/plain",
      });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      success: true,
      summary: "TXT summary",
    });

    expect(extractTextFromFile).toHaveBeenCalledWith(fileBuffer, "txt");
    expect(summarizeDocument).toHaveBeenCalledWith("Text file content");
  });

  it("should return 413 when extracted document text exceeds 100,000 characters", async () => {
    vi.mocked(extractTextFromFile).mockResolvedValue(
      textDocument("a".repeat(100_001)),
    );

    const response = await request(app)
      .post("/api/documents/upload")
      .attach("file", Buffer.from("valid text"), {
        filename: "document.txt",
        contentType: "text/plain",
      });

    expect(response.status).toBe(413);
    expect(response.body).toEqual({
      success: false,
      code: "TEXT_TOO_LONG",
      error: "Document text must not exceed 100,000 characters",
    });

    expect(summarizeDocument).not.toHaveBeenCalled();
  });

  it("should summarize a Markdown file successfully", async () => {
    vi.mocked(extractTextFromFile).mockResolvedValue(
      textDocument("# Document\nMarkdown content"),
    );
    vi.mocked(summarizeDocument).mockResolvedValue("Markdown summary");

    const fileBuffer = Buffer.from("# Document\nMarkdown content");

    const response = await request(app)
      .post("/api/documents/upload")
      .attach("file", fileBuffer, {
        filename: "document.md",
        contentType: "text/markdown",
      });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      success: true,
      summary: "Markdown summary",
    });

    expect(extractTextFromFile).toHaveBeenCalledWith(fileBuffer, "md");
  });

  it("should summarize a DOCX file successfully", async () => {
    vi.mocked(extractTextFromFile).mockResolvedValue(
      textDocument("DOCX document content"),
    );
    vi.mocked(summarizeDocument).mockResolvedValue("DOCX summary");

    const fileBuffer = Buffer.from("fake DOCX content");

    const response = await request(app)
      .post("/api/documents/upload")
      .attach("file", fileBuffer, {
        filename: "document.docx",
        contentType:
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      success: true,
      summary: "DOCX summary",
    });

    expect(extractTextFromFile).toHaveBeenCalledWith(fileBuffer, "docx");
    expect(summarizeDocument).toHaveBeenCalledWith("DOCX document content");
  });

  it.each([
    ["table.csv", "text/csv", "csv"],
    ["table.csv", "application/vnd.ms-excel", "csv"],
    [
      "TABLE.XLSX",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "xlsx",
    ],
  ])(
    "should summarize %s with the MIME type %s",
    async (filename, contentType, fileType) => {
      vi.mocked(extractTextFromFile).mockResolvedValue(textDocument("a: 1"));
      vi.mocked(summarizeDocument).mockResolvedValue("Table summary");

      const fileBuffer = Buffer.from("table");
      const response = await request(app)
        .post("/api/documents/upload")
        .attach("file", fileBuffer, { filename, contentType });

      expect(response.status).toBe(200);
      expect(extractTextFromFile).toHaveBeenCalledWith(fileBuffer, fileType);
    },
  );

  it.each([
    ["table.xlsx", "text/csv"],
    ["table.csv", "image/png"],
    ["table.xls", "application/vnd.ms-excel"],
  ])("should reject %s with the MIME type %s", async (filename, contentType) => {
    const response = await request(app)
      .post("/api/documents/upload")
      .attach("file", Buffer.from("table"), { filename, contentType });

    expect(response.status).toBe(400);
    expect(response.body.code).toBe("UNSUPPORTED_FILE_TYPE");
    expect(extractTextFromFile).not.toHaveBeenCalled();
  });

  it.each(["csv", "xlsx"])(
    "should return 400 when a %s file is damaged",
    async (extension) => {
      vi.mocked(extractTextFromFile).mockRejectedValue(
        new Error(`Invalid ${extension.toUpperCase()} file`),
      );

      const response = await request(app)
        .post("/api/documents/upload")
        .attach("file", Buffer.from("table"), {
          filename: `table.${extension}`,
          contentType: "application/octet-stream",
        });

      expect(response.status).toBe(400);
      expect(response.body.code).toBe("INVALID_FILE");
    },
  );

  it("should return 400 when a text file contains no extractable text", async () => {
    vi.mocked(extractTextFromFile).mockRejectedValue(
      new Error("No extractable text found in file"),
    );

    const response = await request(app)
      .post("/api/documents/upload")
      .attach("file", Buffer.from(""), {
        filename: "empty.txt",
        contentType: "text/plain",
      });

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      success: false,
      code: "NO_EXTRACTABLE_TEXT",
      error: "No extractable text found in file",
    });

    expect(summarizeDocument).not.toHaveBeenCalled();
  });

  it("should return 500 when PDF extraction fails", async () => {
    vi.mocked(extractTextFromPdf).mockRejectedValue(
      new Error("Simulated PDF extraction failure"),
    );

    const response = await request(app)
      .post("/api/documents/upload")
      .attach("file", Buffer.from("fake PDF content"), {
        filename: "sample.pdf",
        contentType: "application/pdf",
      });

    expect(response.status).toBe(500);
    expect(response.body).toEqual({
      success: false,
      code: "INTERNAL_ERROR",
      error: "Failed to process document",
    });

    expect(summarizeDocument).not.toHaveBeenCalled();
  });

  it("should return 400 when a PDF file is invalid", async () => {
    vi.mocked(extractTextFromPdf).mockRejectedValue(
      new Error("Invalid PDF file"),
    );

    const response = await request(app)
      .post("/api/documents/upload")
      .attach("file", Buffer.from("invalid PDF"), {
        filename: "invalid.pdf",
        contentType: "application/pdf",
      });

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      success: false,
      code: "INVALID_FILE",
      error: "File is damaged or cannot be read",
    });

    expect(summarizeDocument).not.toHaveBeenCalled();
  });

  it("should return 400 when a text file has invalid UTF-8 encoding", async () => {
    vi.mocked(extractTextFromFile).mockRejectedValue(
      new Error("Invalid text file encoding"),
    );

    const response = await request(app)
      .post("/api/documents/upload")
      .attach("file", Buffer.from([0xff, 0xfe, 0xfd]), {
        filename: "invalid.txt",
        contentType: "text/plain",
      });

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      success: false,
      code: "INVALID_FILE",
      error: "File is damaged or cannot be read",
    });

    expect(summarizeDocument).not.toHaveBeenCalled();
  });

  it("should return 400 when a DOCX file is invalid", async () => {
    vi.mocked(extractTextFromFile).mockRejectedValue(
      new Error("Invalid DOCX file"),
    );

    const response = await request(app)
      .post("/api/documents/upload")
      .attach("file", Buffer.from("invalid DOCX"), {
        filename: "invalid.docx",
        contentType:
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      });

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      success: false,
      code: "INVALID_FILE",
      error: "File is damaged or cannot be read",
    });

    expect(summarizeDocument).not.toHaveBeenCalled();
  });
});

describe("POST /api/documents/search", () => {
  it("should return 400 when the query is empty", async () => {
    const response = await request(app)
      .post("/api/documents/search")
      .field("query", "   ")
      .attach("file", Buffer.from("fake PDF content"), {
        filename: "sample.pdf",
        contentType: "application/pdf",
      });

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      success: false,
      error: "Query is required",
    });
  });

  it("should return 413 when the search query exceeds 2,000 characters", async () => {
    const response = await request(app)
      .post("/api/documents/search")
      .send({
        query: "a".repeat(2_001),
        documentId: "existing-document-id",
      });

    expect(response.status).toBe(413);
    expect(response.body).toEqual({
      success: false,
      error: "Search query must not exceed 2,000 characters",
    });

    expect(semanticSearch).not.toHaveBeenCalled();
    expect(semanticSearchPrepared).not.toHaveBeenCalled();
  });

  it("should return 400 when no file or documentId is provided", async () => {
    const response = await request(app)
      .post("/api/documents/search")
      .field("query", "How many remote work days?");

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      success: false,
      error: "A supported document file or documentId is required",
    });
  });

  it("should return search results when the request is valid", async () => {
    vi.mocked(extractTextFromPdf).mockResolvedValue(
      textDocument("Employees can work from home two days a week."),
    );

    vi.mocked(semanticSearch).mockResolvedValue([
      {
        index: 0,
        content: "Employees can work from home two days a week.",
        score: 0.95,
      },
    ]);

    const response = await request(app)
      .post("/api/documents/search")
      .field("query", "How many remote work days?")
      .attach("file", Buffer.from("fake PDF content"), {
        filename: "sample.pdf",
        contentType: "application/pdf",
      });

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.query).toBe("How many remote work days?");
    expect(response.body.results).toHaveLength(1);
    expect(response.body.results[0].score).toBe(0.95);

    expect(semanticSearch).toHaveBeenCalledWith(
      "How many remote work days?",
      [
        {
          index: 0,
          content: "Employees can work from home two days a week.",
        },
      ],
      3,
      -1,
    );
  });

  it("should return 500 when PDF extraction fails", async () => {
    vi.mocked(extractTextFromPdf).mockRejectedValue(
      new Error("Simulated PDF extraction failure"),
    );

    const response = await request(app)
      .post("/api/documents/search")
      .field("query", "How many remote work days?")
      .attach("file", Buffer.from("fake PDF content"), {
        filename: "sample.pdf",
        contentType: "application/pdf",
      });

    expect(response.status).toBe(500);
    expect(response.body).toEqual({
      success: false,
      code: "INTERNAL_ERROR",
      error: "Failed to search document",
    });
    expect(semanticSearch).not.toHaveBeenCalled();
  });

  it("should return 404 when the documentId does not exist", async () => {
    const response = await request(app).post("/api/documents/search").send({
      query: "What is this document about?",
      documentId: "non-existing-document-id",
    });

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      success: false,
      error: "Document not found",
    });

    expect(semanticSearchPrepared).not.toHaveBeenCalled();
  });

  it("should search a previously indexed document", async () => {
    const embeddedChunks = [
      {
        index: 0,
        content: "Employees can work from home two days a week.",
        embedding: [0.8, 0.2],
      },
    ];

    vi.mocked(getDocument).mockReturnValue(embeddedChunks);
    vi.mocked(semanticSearchPrepared).mockResolvedValue([
      {
        index: 0,
        content: "Employees can work from home two days a week.",
        score: 0.95,
      },
    ]);

    const response = await request(app).post("/api/documents/search").send({
      query: "How many remote work days?",
      documentId: "existing-document-id",
    });

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.documentId).toBe("existing-document-id");
    expect(response.body.results).toHaveLength(1);

    expect(getDocument).toHaveBeenCalledWith("existing-document-id");
    expect(semanticSearchPrepared).toHaveBeenCalledWith(
      "How many remote work days?",
      embeddedChunks,
      3,
      -1,
    );
  });

  it("should keep a low-scoring best match and drop distant results", async () => {
    const best = { index: 1, content: "Equipment", score: 0.56 };
    const close = { index: 0, content: "Laptops", score: 0.5 };
    const distant = { index: 2, content: "Vacation", score: 0.4 };

    vi.mocked(getDocument).mockReturnValue([]);
    vi.mocked(semanticSearchPrepared).mockResolvedValue([best, close, distant]);

    const response = await request(app).post("/api/documents/search").send({
      query: "ציוד",
      documentId: "existing-document-id",
    });

    expect(response.status).toBe(200);
    expect(response.body.results).toEqual([best, close]);
  });
});

describe("POST /api/documents/index", () => {
  it("should return 400 when no file is uploaded", async () => {
    const response = await request(app).post("/api/documents/index");

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      success: false,
      error: "A document file is required",
    });
  });

  it("should index a PDF and return a documentId", async () => {
    const embeddedChunks = [
      {
        index: 0,
        content: "Employees can work from home two days a week.",
        embedding: [0.8, 0.2],
      },
    ];

    vi.mocked(extractTextFromPdf).mockResolvedValue(
      textDocument("Employees can work from home two days a week."),
    );
    vi.mocked(prepareChunks).mockResolvedValue(embeddedChunks);
    vi.mocked(createDocument).mockReturnValue("test-document-id");

    const response = await request(app)
      .post("/api/documents/index")
      .attach("file", Buffer.from("fake PDF content"), {
        filename: "sample.pdf",
        contentType: "application/pdf",
      });

    expect(response.status).toBe(201);
    expect(response.body).toEqual({
      success: true,
      documentId: "test-document-id",
      message: "Document indexed successfully",
      chunksCount: 1,
    });

    expect(prepareChunks).toHaveBeenCalledWith([
      {
        index: 0,
        content: "Employees can work from home two days a week.",
      },
    ]);
    expect(completeDocument).toHaveBeenCalledWith(
      response.body.documentId,
      embeddedChunks,
    );
    expect(createDocument).toHaveBeenCalledWith("sample.pdf", {
      size: Buffer.byteLength("fake PDF content"),
      text: "Employees can work from home two days a week.",
    });
  });

  it("should preserve a Hebrew filename when indexing a PDF", async () => {
    const embeddedChunks = [
      {
        index: 0,
        content: "A valid PDF document.",
        embedding: [0.8, 0.2],
      },
    ];

    const hebrewFileName = "תמר לב - פיתוח תוכנה.pdf";

    vi.mocked(extractTextFromPdf).mockResolvedValue(
      textDocument("A valid PDF document."),
    );
    vi.mocked(prepareChunks).mockResolvedValue(embeddedChunks);
    vi.mocked(createDocument).mockReturnValue("hebrew-document-id");

    const response = await request(app)
      .post("/api/documents/index")
      .attach("file", Buffer.from("fake PDF content"), {
        filename: hebrewFileName,
        contentType: "application/pdf",
      });

    expect(response.status).toBe(201);
    expect(completeDocument).toHaveBeenCalledWith(
      response.body.documentId,
      embeddedChunks,
    );
    expect(createDocument).toHaveBeenCalledWith(hebrewFileName, {
      size: Buffer.byteLength("fake PDF content"),
      text: "A valid PDF document.",
    });
  });

  it("should index a TXT file successfully", async () => {
    const embeddedChunks = [
      {
        index: 0,
        content: "Text document content",
        embedding: [0.5, 0.5],
      },
    ];

    vi.mocked(extractTextFromFile).mockResolvedValue(
      textDocument("Text document content"),
    );
    vi.mocked(prepareChunks).mockResolvedValue(embeddedChunks);
    vi.mocked(createDocument).mockReturnValue("txt-document-id");

    const response = await request(app)
      .post("/api/documents/index")
      .attach("file", Buffer.from("Text document content"), {
        filename: "document.txt",
        contentType: "text/plain",
      });

    expect(response.status).toBe(201);
    expect(response.body.documentId).toBe("txt-document-id");
    expect(response.body.chunksCount).toBe(1);
    expect(completeDocument).toHaveBeenCalledWith(
      response.body.documentId,
      embeddedChunks,
    );
    expect(createDocument).toHaveBeenCalledWith("document.txt", {
      size: Buffer.byteLength("Text document content"),
      text: "Text document content",
    });
  });

  it("should pass the file details when replacing a document", async () => {
    const embeddedChunks = [
      { index: 0, content: "New content", embedding: [0.5, 0.5] },
    ];

    vi.mocked(extractTextFromFile).mockResolvedValue(textDocument("New content"));
    vi.mocked(prepareChunks).mockResolvedValue(embeddedChunks);
    vi.mocked(replaceDocument).mockReturnValue(true);

    const response = await request(app)
      .post("/api/documents/index")
      .field("replaceDocumentId", "document-123")
      .attach("file", Buffer.from("New content"), {
        filename: "new.txt",
        contentType: "text/plain",
      });

    expect(response.status).toBe(201);
    expect(response.body.documentId).toBe("document-123");
    expect(replaceDocument).toHaveBeenCalledWith(
      "document-123",
      embeddedChunks,
      "new.txt",
      { size: Buffer.byteLength("New content"), text: "New content" },
    );
    expect(createDocument).not.toHaveBeenCalled();
  });

  it("should not call the AI service when the document to replace is missing", async () => {
    vi.mocked(extractTextFromFile).mockResolvedValue(textDocument("New content"));
    vi.mocked(getDocumentStatus).mockReturnValue(undefined);

    const response = await request(app)
      .post("/api/documents/index")
      .field("replaceDocumentId", "missing-document")
      .attach("file", Buffer.from("New content"), {
        filename: "new.txt",
        contentType: "text/plain",
      });

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      success: false,
      error: "Document to replace was not found",
    });
    expect(prepareChunks).not.toHaveBeenCalled();
    expect(replaceDocument).not.toHaveBeenCalled();
  });

  it.each(["pending", "processing"] as const)(
    "should not replace a document whose status is %s",
    async (status) => {
      vi.mocked(extractTextFromFile).mockResolvedValue(textDocument("New content"));
      vi.mocked(getDocumentStatus).mockReturnValue(status);

      const response = await request(app)
        .post("/api/documents/index")
        .field("replaceDocumentId", "document-123")
        .attach("file", Buffer.from("New content"), {
          filename: "new.txt",
          contentType: "text/plain",
        });

      expect(response.status).toBe(409);
      expect(response.body.code).toBe("DOCUMENT_NOT_READY");
      expect(prepareChunks).not.toHaveBeenCalled();
      expect(replaceDocument).not.toHaveBeenCalled();
    },
  );

  it("should allow replacing a failed document", async () => {
    vi.mocked(extractTextFromFile).mockResolvedValue(textDocument("New content"));
    vi.mocked(getDocumentStatus).mockReturnValue("failed");
    vi.mocked(prepareChunks).mockResolvedValue([]);
    vi.mocked(replaceDocument).mockReturnValue(true);

    const response = await request(app)
      .post("/api/documents/index")
      .field("replaceDocumentId", "document-123")
      .attach("file", Buffer.from("New content"), {
        filename: "new.txt",
        contentType: "text/plain",
      });

    expect(response.status).toBe(201);
  });

  it("should return 404 when the document is deleted during replacement", async () => {
    vi.mocked(extractTextFromFile).mockResolvedValue(textDocument("New content"));
    vi.mocked(prepareChunks).mockResolvedValue([]);
    vi.mocked(replaceDocument).mockReturnValue(false);

    const response = await request(app)
      .post("/api/documents/index")
      .field("replaceDocumentId", "document-123")
      .attach("file", Buffer.from("New content"), {
        filename: "new.txt",
        contentType: "text/plain",
      });

    expect(response.status).toBe(404);
    expect(response.body.error).toBe("Document to replace was not found");
  });

  it("should keep the original error when saving the failed status fails", async () => {
    vi.mocked(extractTextFromFile).mockResolvedValue(textDocument("New content"));
    vi.mocked(createDocument).mockReturnValue("document-123");
    vi.mocked(prepareChunks).mockRejectedValue({ status: 429 });
    vi.mocked(setDocumentStatus).mockImplementation((_id, status) => {
      if (status === "failed") throw new Error("Disk is full");
      return true;
    });

    const response = await request(app)
      .post("/api/documents/index")
      .attach("file", Buffer.from("New content"), {
        filename: "new.txt",
        contentType: "text/plain",
      });

    expect(response.status).toBe(503);
    expect(response.body.code).toBe("AI_QUOTA_EXCEEDED");
  });

  it("should keep the previous version when processing the new one fails", async () => {
    vi.mocked(extractTextFromFile).mockResolvedValue(textDocument("New content"));
    vi.mocked(prepareChunks).mockRejectedValue({ status: 503 });

    const response = await request(app)
      .post("/api/documents/index")
      .field("replaceDocumentId", "document-123")
      .attach("file", Buffer.from("New content"), {
        filename: "new.txt",
        contentType: "text/plain",
      });

    expect(response.status).toBe(503);
    expect(replaceDocument).not.toHaveBeenCalled();
    expect(setDocumentStatus).not.toHaveBeenCalled();
    expect(createDocument).not.toHaveBeenCalled();
  });

  it("should index a Markdown file successfully", async () => {
    const embeddedChunks = [
      {
        index: 0,
        content: "# Project Overview\nMarkdown document content",
        embedding: [0.5, 0.5],
      },
    ];

    const fileBuffer = Buffer.from(
      "# Project Overview\nMarkdown document content",
    );

    vi.mocked(extractTextFromFile).mockResolvedValue(
      textDocument("# Project Overview\nMarkdown document content"),
    );
    vi.mocked(prepareChunks).mockResolvedValue(embeddedChunks);
    vi.mocked(createDocument).mockReturnValue("markdown-document-id");

    const response = await request(app)
      .post("/api/documents/index")
      .attach("file", fileBuffer, {
        filename: "document.md",
        contentType: "text/markdown",
      });

    expect(response.status).toBe(201);
    expect(response.body.documentId).toBe("markdown-document-id");
    expect(extractTextFromFile).toHaveBeenCalledWith(fileBuffer, "md");
    expect(completeDocument).toHaveBeenCalledWith(
      response.body.documentId,
      embeddedChunks,
    );
    expect(createDocument).toHaveBeenCalledWith("document.md", {
      size: fileBuffer.length,
      text: "# Project Overview\nMarkdown document content",
    });
  });

  it("should index a DOCX file successfully", async () => {
    const embeddedChunks = [
      {
        index: 0,
        content: "DOCX document content",
        embedding: [0.5, 0.5],
      },
    ];

    const fileBuffer = Buffer.from("fake DOCX content");

    vi.mocked(extractTextFromFile).mockResolvedValue(
      textDocument("DOCX document content"),
    );
    vi.mocked(prepareChunks).mockResolvedValue(embeddedChunks);
    vi.mocked(createDocument).mockReturnValue("docx-document-id");

    const response = await request(app)
      .post("/api/documents/index")
      .attach("file", fileBuffer, {
        filename: "document.docx",
        contentType:
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      });

    expect(response.status).toBe(201);
    expect(response.body).toEqual({
      success: true,
      documentId: "docx-document-id",
      message: "Document indexed successfully",
      chunksCount: 1,
    });

    expect(extractTextFromFile).toHaveBeenCalledWith(fileBuffer, "docx");
    expect(prepareChunks).toHaveBeenCalledWith([
      {
        index: 0,
        content: "DOCX document content",
      },
    ]);
    expect(completeDocument).toHaveBeenCalledWith(
      response.body.documentId,
      embeddedChunks,
    );
    expect(createDocument).toHaveBeenCalledWith("document.docx", {
      size: fileBuffer.length,
      text: "DOCX document content",
    });
  });

  it("should return 400 when the uploaded file type is unsupported", async () => {
    const response = await request(app)
      .post("/api/documents/index")
      .attach("file", Buffer.from("image content"), {
        filename: "document.png",
        contentType: "image/png",
      });

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      success: false,
      code: "UNSUPPORTED_FILE_TYPE",
      error: "Unsupported file type",
    });

    expect(prepareChunks).not.toHaveBeenCalled();
    expect(createDocument).not.toHaveBeenCalled();
  });

  it("should return 500 when preparing chunks fails", async () => {
    vi.mocked(extractTextFromPdf).mockResolvedValue(
      textDocument("A valid PDF document"),
    );
    vi.mocked(createDocument).mockReturnValue("test-document-id");
    vi.mocked(prepareChunks).mockRejectedValue(
      new Error("Simulated embedding failure"),
    );

    const response = await request(app)
      .post("/api/documents/index")
      .attach("file", Buffer.from("fake PDF content"), {
        filename: "sample.pdf",
        contentType: "application/pdf",
      });

    expect(response.status).toBe(500);
    expect(response.body).toEqual({
      success: false,
      code: "INTERNAL_ERROR",
      error: "Failed to index document",
    });

    expect(vi.mocked(setDocumentStatus).mock.calls).toEqual([
      ["test-document-id", "processing"],
      ["test-document-id", "failed"],
    ]);
    expect(completeDocument).not.toHaveBeenCalled();
  });

  it("should return 404 when the document is deleted during processing", async () => {
    vi.mocked(extractTextFromFile).mockResolvedValue(textDocument("Text"));
    vi.mocked(prepareChunks).mockResolvedValue([]);
    vi.mocked(createDocument).mockReturnValue("test-document-id");
    vi.mocked(completeDocument).mockReturnValue(false);

    const response = await request(app)
      .post("/api/documents/index")
      .attach("file", Buffer.from("Text"), {
        filename: "document.txt",
        contentType: "text/plain",
      });

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      success: false,
      error: "Document not found",
    });
  });

  it("should return 503 when the AI service quota is exceeded", async () => {
    vi.mocked(extractTextFromPdf).mockResolvedValue(
      textDocument("A valid PDF document"),
    );

    vi.mocked(prepareChunks).mockRejectedValue({
      status: 429,
      message: "Quota exceeded",
    });

    const response = await request(app)
      .post("/api/documents/index")
      .attach("file", Buffer.from("fake PDF content"), {
        filename: "sample.pdf",
        contentType: "application/pdf",
      });

    expect(response.status).toBe(503);
    expect(response.body).toEqual({
      success: false,
      code: "AI_QUOTA_EXCEEDED",
      error: "AI service quota exceeded. Please try again later.",
    });

    expect(completeDocument).not.toHaveBeenCalled();
  });
});

describe("POST /api/documents/ask", () => {
  it("should return 400 when the question is empty", async () => {
    const response = await request(app).post("/api/documents/ask").send({
      documentId: "test-document-id",
      question: "   ",
    });

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      success: false,
      error: "Question is required",
    });
  });

  it("should return 413 when the question exceeds 2,000 characters", async () => {
    const response = await request(app)
      .post("/api/documents/ask")
      .send({
        documentId: "test-document-id",
        question: "a".repeat(2_001),
      });

    expect(response.status).toBe(413);
    expect(response.body).toEqual({
      success: false,
      error: "Question must not exceed 2,000 characters",
    });

    expect(getDocument).not.toHaveBeenCalled();
    expect(semanticSearchPrepared).not.toHaveBeenCalled();
    expect(answerQuestion).not.toHaveBeenCalled();
  });

  it("should return 400 when the documentId is missing", async () => {
    const response = await request(app).post("/api/documents/ask").send({
      question: "What is the office policy?",
    });

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      success: false,
      error: "Document ID is required",
    });
  });

  it("should return 404 when the document does not exist", async () => {
    const response = await request(app).post("/api/documents/ask").send({
      documentId: "non-existing-document-id",
      question: "What is the office policy?",
    });

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      success: false,
      error: "Document not found",
    });

    expect(semanticSearchPrepared).not.toHaveBeenCalled();
    expect(answerQuestion).not.toHaveBeenCalled();
  });

  it("should answer a question using the indexed document", async () => {
    const embeddedChunks = [
      {
        index: 0,
        content: "Employees can work from home two days a week.",
        embedding: [0.8, 0.2],
      },
    ];

    const searchResults = [
      {
        index: 0,
        content: "Employees can work from home two days a week.",
        score: 0.95,
      },
    ];

    vi.mocked(getDocument).mockReturnValue(embeddedChunks);
    vi.mocked(semanticSearchPrepared).mockResolvedValue(searchResults);
    vi.mocked(answerQuestion).mockResolvedValue(
      "Employees can work remotely two days a week.",
    );

    const response = await request(app).post("/api/documents/ask").send({
      documentId: "test-document-id",
      question: "How many remote work days?",
    });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      success: true,
      documentId: "test-document-id",
      question: "How many remote work days?",
      answer: "Employees can work remotely two days a week.",
      sources: searchResults,
    });

    expect(semanticSearchPrepared).toHaveBeenCalledWith(
      "How many remote work days?",
      embeddedChunks,
      3,
      -1,
    );

    expect(addQuestionToHistory).toHaveBeenCalledWith(
      "test-document-id",
      "How many remote work days?",
      "Employees can work remotely two days a week.",
      searchResults,
    );
  });

  it("should summarize the whole document when asked for a summary", async () => {
    vi.mocked(getDocument).mockReturnValue([]);
    vi.mocked(getDocumentDetails).mockReturnValue(documentDetails);
    vi.mocked(summarizeDocument).mockResolvedValue("סיכום קצר");

    const response = await request(app).post("/api/documents/ask").send({
      documentId: "document-123",
      question: "תסכם לי את המסמך",
    });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      success: true,
      documentId: "document-123",
      question: "תסכם לי את המסמך",
      answer: "סיכום קצר",
      sources: [],
      isSummary: true,
    });
    expect(summarizeDocument).toHaveBeenCalledWith("Full document text");
    expect(addQuestionToHistory).toHaveBeenCalledWith(
      "document-123",
      "תסכם לי את המסמך",
      "סיכום קצר",
      [],
      true,
    );
    expect(semanticSearchPrepared).not.toHaveBeenCalled();
    expect(answerQuestion).not.toHaveBeenCalled();
  });

  it("should preserve a Hebrew question when answering an indexed document", async () => {
    const embeddedChunks = [
      {
        index: 0,
        content: "Employees can work from home two days a week.",
        embedding: [0.8, 0.2],
      },
    ];

    const searchResults = [
      {
        index: 0,
        content: "Employees can work from home two days a week.",
        score: 0.95,
      },
    ];

    const question = "כמה ימים בשבוע העובדים יכולים לעבוד מהבית?";
    const answer = "העובדים יכולים לעבוד מהבית יומיים בשבוע.";

    vi.mocked(getDocument).mockReturnValue(embeddedChunks);
    vi.mocked(semanticSearchPrepared).mockResolvedValue(searchResults);
    vi.mocked(answerQuestion).mockResolvedValue(answer);

    const response = await request(app).post("/api/documents/ask").send({
      documentId: "test-document-id",
      question,
    });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      success: true,
      documentId: "test-document-id",
      question,
      answer,
      sources: searchResults,
    });

    expect(semanticSearchPrepared).toHaveBeenCalledWith(
      question,
      embeddedChunks,
      3,
      -1,
    );

    expect(answerQuestion).toHaveBeenCalledWith(question, searchResults);
  });

  it("should answer from the closest chunk even when its score is low", async () => {
    const closest = { index: 0, content: "Dana Levi, developer", score: 0.6 };
    const distant = { index: 1, content: "Volunteering", score: 0.4 };
    const question = "Whose resume is this?";

    vi.mocked(getDocument).mockReturnValue([
      { index: 0, content: closest.content, embedding: [0.8, 0.2] },
      { index: 1, content: distant.content, embedding: [0.2, 0.8] },
    ]);
    vi.mocked(semanticSearchPrepared).mockResolvedValue([closest, distant]);
    vi.mocked(answerQuestion).mockResolvedValue("Dana Levi");

    const response = await request(app).post("/api/documents/ask").send({
      documentId: "test-document-id",
      question,
    });

    expect(response.status).toBe(200);
    expect(response.body.sources).toEqual([closest]);
    expect(answerQuestion).toHaveBeenCalledWith(question, [closest]);
  });

  it("should return a fallback answer when no relevant chunks are found", async () => {
    const embeddedChunks = [
      {
        index: 0,
        content: "A document about office policies.",
        embedding: [0.8, 0.2],
      },
    ];

    vi.mocked(getDocument).mockReturnValue(embeddedChunks);
    vi.mocked(semanticSearchPrepared).mockResolvedValue([]);

    const response = await request(app).post("/api/documents/ask").send({
      documentId: "test-document-id",
      question: "What is the weather today?",
    });

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.documentId).toBe("test-document-id");
    expect(response.body.question).toBe("What is the weather today?");
    expect(response.body.sources).toEqual([]);
    expect(response.body.answer).toBe(
      "אין מספיק מידע במסמך כדי לענות על השאלה.",
    );

    expect(answerQuestion).not.toHaveBeenCalled();

    expect(addQuestionToHistory).toHaveBeenCalledWith(
      "test-document-id",
      "What is the weather today?",
      "אין מספיק מידע במסמך כדי לענות על השאלה.",
      [],
    );
  });

  it("should return a fallback answer when retrieved chunks do not contain the answer", async () => {
    const embeddedChunks = [
      {
        index: 0,
        content: "Employees can work from home two days a week.",
        embedding: [0.8, 0.2],
      },
    ];

    const searchResults = [
      {
        index: 0,
        content: "Employees can work from home two days a week.",
        score: 0.9,
      },
    ];

    const fallbackAnswer = "אין מספיק מידע במסמך כדי לענות על השאלה.";

    vi.mocked(getDocument).mockReturnValue(embeddedChunks);
    vi.mocked(semanticSearchPrepared).mockResolvedValue(searchResults);
    vi.mocked(answerQuestion).mockResolvedValue(fallbackAnswer);

    const response = await request(app).post("/api/documents/ask").send({
      documentId: "test-document-id",
      question: "What is the company's vacation policy?",
    });

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.answer).toBe(fallbackAnswer);
    expect(response.body.sources).toEqual([]);

    expect(answerQuestion).toHaveBeenCalledOnce();
    expect(addQuestionToHistory).toHaveBeenCalledWith(
      "test-document-id",
      "What is the company's vacation policy?",
      fallbackAnswer,
      [],
    );
  });

  it("should return 500 when answering the question fails", async () => {
    const embeddedChunks = [
      {
        index: 0,
        content: "A document about office policies.",
        embedding: [0.8, 0.2],
      },
    ];

    vi.mocked(getDocument).mockReturnValue(embeddedChunks);
    vi.mocked(semanticSearchPrepared).mockResolvedValue([
      {
        index: 0,
        content: "A document about office policies.",
        score: 0.9,
      },
    ]);
    vi.mocked(answerQuestion).mockRejectedValue(
      new Error("Simulated Gemini failure"),
    );

    const response = await request(app).post("/api/documents/ask").send({
      documentId: "test-document-id",
      question: "What is the office policy?",
    });

    expect(response.status).toBe(500);
    expect(response.body).toEqual({
      success: false,
      code: "INTERNAL_ERROR",
      error: "Failed to answer question",
    });

    expect(addQuestionToHistory).not.toHaveBeenCalled();
  });

  it("should return 503 when the AI service quota is exceeded", async () => {
    const embeddedChunks = [
      {
        index: 0,
        content: "A document about office policies.",
        embedding: [0.8, 0.2],
      },
    ];

    vi.mocked(getDocument).mockReturnValue(embeddedChunks);
    vi.mocked(semanticSearchPrepared).mockResolvedValue([
      {
        index: 0,
        content: "A document about office policies.",
        score: 0.9,
      },
    ]);
    vi.mocked(answerQuestion).mockRejectedValue({
      status: 429,
      message: "Quota exceeded",
    });

    const response = await request(app).post("/api/documents/ask").send({
      documentId: "test-document-id",
      question: "What is the office policy?",
    });

    expect(response.status).toBe(503);
    expect(response.body).toEqual({
      success: false,
      code: "AI_QUOTA_EXCEEDED",
      error: "AI service quota exceeded. Please try again later.",
    });
  });

  it("should return 503 when the AI service is temporarily unavailable", async () => {
    const embeddedChunks = [
      {
        index: 0,
        content: "A document about office policies.",
        embedding: [0.8, 0.2],
      },
    ];

    vi.mocked(getDocument).mockReturnValue(embeddedChunks);
    vi.mocked(semanticSearchPrepared).mockResolvedValue([
      {
        index: 0,
        content: "A document about office policies.",
        score: 0.9,
      },
    ]);
    vi.mocked(answerQuestion).mockRejectedValue({
      status: 503,
      message: "Service unavailable",
    });

    const response = await request(app).post("/api/documents/ask").send({
      documentId: "test-document-id",
      question: "What is the office policy?",
    });

    expect(response.status).toBe(503);
    expect(response.body).toEqual({
      success: false,
      code: "AI_UNAVAILABLE",
      error: "AI service is temporarily unavailable. Please try again later.",
    });
  });

  it.each([
    {
      name: "deadline exceeded",
      error: { status: 504 },
    },
    {
      name: "connection error",
      error: Object.assign(new Error("Connection failed"), {
        name: "ConnectionError",
      }),
    },
    {
      name: "request timeout",
      error: Object.assign(new Error("Request timed out"), {
        name: "RequestTimeoutError",
      }),
    },
  ])("should return 503 for an AI $name", async ({ error }) => {
    const embeddedChunks = [
      {
        index: 0,
        content: "A document about office policies.",
        embedding: [0.8, 0.2],
      },
    ];

    vi.mocked(getDocument).mockReturnValue(embeddedChunks);
    vi.mocked(semanticSearchPrepared).mockResolvedValue([
      {
        index: 0,
        content: "A document about office policies.",
        score: 0.9,
      },
    ]);
    vi.mocked(answerQuestion).mockRejectedValue(error);

    const response = await request(app).post("/api/documents/ask").send({
      documentId: "test-document-id",
      question: "What is the office policy?",
    });

    expect(response.status).toBe(503);
    expect(response.body).toEqual({
      success: false,
      code: "AI_UNAVAILABLE",
      error: "AI service is temporarily unavailable. Please try again later.",
    });
  });
});

describe("AI request rate limit", () => {
  it.each([
    "/api/documents/summary",
    "/api/documents/upload",
    "/api/documents/search",
    "/api/documents/ask",
    "/api/documents/index",
    "/API/DOCUMENTS/ask",
  ])("should block requests over the limit to %s", async (url) => {
    const limitedApp = createApp(undefined, 1);

    const allowed = await request(limitedApp).post(url);
    const blocked = await request(limitedApp).post(url);

    expect(allowed.status).toBe(400);
    expect(blocked.status).toBe(429);
    expect(blocked.body).toEqual({
      success: false,
      code: "RATE_LIMITED",
      error: "Too many requests. Please try again in a minute.",
    });
  });

  it("should not limit listing documents", async () => {
    vi.mocked(listDocuments).mockReturnValue([]);
    const limitedApp = createApp(undefined, 1);

    await request(limitedApp).post("/api/documents/ask");
    await request(limitedApp).post("/api/documents/ask");
    const response = await request(limitedApp).get("/api/documents");

    expect(response.status).toBe(200);
  });

  it("should allow 15 requests per minute by default", async () => {
    const defaultApp = createApp();
    const statuses: number[] = [];

    for (let i = 0; i < 16; i++) {
      const response = await request(defaultApp).post("/api/documents/ask");
      statuses.push(response.status);
    }

    expect(statuses.slice(0, 15).every((status) => status === 400)).toBe(true);
    expect(statuses[15]).toBe(429);
  });
});

describe("Document text length limit", () => {
  it.each(["index", "search"])(
    "should reject text over 100,000 characters in /%s before calling the AI service",
    async (route) => {
      vi.mocked(extractTextFromFile).mockResolvedValue(
      textDocument("a".repeat(100_001)),
    );

      const response = await request(app)
        .post(`/api/documents/${route}`)
        .field("query", "test")
        .attach("file", Buffer.from("valid text"), {
          filename: "document.txt",
          contentType: "text/plain",
        });

      expect(response.status).toBe(413);
      expect(response.body).toEqual({
        success: false,
        code: "TEXT_TOO_LONG",
        error: "Document text must not exceed 100,000 characters",
      });
      expect(prepareChunks).not.toHaveBeenCalled();
      expect(semanticSearch).not.toHaveBeenCalled();
    },
  );

  it("should index text of exactly 100,000 characters", async () => {
    vi.mocked(extractTextFromFile).mockResolvedValue(
      textDocument("a".repeat(100_000)),
    );
    vi.mocked(prepareChunks).mockResolvedValue([]);
    vi.mocked(createDocument).mockReturnValue("document-123");

    const response = await request(app)
      .post("/api/documents/index")
      .attach("file", Buffer.from("valid text"), {
        filename: "document.txt",
        contentType: "text/plain",
      });

    expect(response.status).toBe(201);
  });
});

describe("Document input error codes", () => {
  it.each(["index", "search"])(
    "should return a specific code from /%s when a file has no text",
    async (route) => {
      vi.mocked(extractTextFromPdf).mockRejectedValue(
        new Error("No extractable text found in file"),
      );

      const response = await request(app)
        .post(`/api/documents/${route}`)
        .field("query", "test")
        .attach("file", Buffer.from("PDF"), {
          filename: "scanned.pdf",
          contentType: "application/pdf",
        });

      expect(response.status).toBe(400);
      expect(response.body).toEqual({
        success: false,
        code: "NO_EXTRACTABLE_TEXT",
        error: "No extractable text found in file",
      });
    },
  );
});
