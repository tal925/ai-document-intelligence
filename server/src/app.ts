import express from "express";
import { rateLimit } from "express-rate-limit";
import type { AiServices } from "./services/aiServices.js";
import multer from "multer";
import { extractTextFromPdf } from "./services/pdfService.js";
import { chunkDocument, joinChunks } from "./services/chunkingService.js";
import type { ExtractedDocument } from "./services/documentSections.js";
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
import { isNoAnswer, NO_ANSWER_TEXT } from "./services/noAnswer.js";
import { isConnectionError } from "./services/retryService.js";
import type { EmbeddedChunk } from "./services/semanticSearchService.js";

const MAX_QUESTION_LENGTH = 2_000;
const MAX_SEARCH_QUERY_LENGTH = 2_000;
const MAX_DOCUMENT_TEXT_LENGTH = 100_000;

// Map file problems to the code and message returned to the client.
const DOCUMENT_INPUT_ERRORS = new Map([
  [
    "Unsupported file type",
    { code: "UNSUPPORTED_FILE_TYPE", error: "Unsupported file type" },
  ],
  [
    "No extractable text found in file",
    {
      code: "NO_EXTRACTABLE_TEXT",
      error: "No extractable text found in file",
    },
  ],
  ...["Invalid PDF file", "Invalid DOCX file", "Invalid text file encoding"].map(
    (message) =>
      [
        message,
        { code: "INVALID_FILE", error: "File is damaged or cannot be read" },
      ] as const,
  ),
]);

// Load real AI services only when they are needed.
const defaultAiServices: AiServices = {
  summarizeDocument: async (content) =>
    (await import("./services/geminiService.js")).summarizeDocument(content),

  answerQuestion: async (question, chunks) =>
    (await import("./services/geminiService.js")).answerQuestion(
      question,
      chunks,
    ),

  prepareChunks: async (chunks) =>
    (await import("./services/semanticSearchService.js")).prepareChunks(chunks),

  semanticSearch: async (query, chunks, topK) => {
    const service = await import("./services/semanticSearchService.js");

    return topK === undefined
      ? service.semanticSearch(query, chunks)
      : service.semanticSearch(query, chunks, topK);
  },

  semanticSearchPrepared: async (query, chunks, topK, minSimilarityScore) => {
    const service = await import("./services/semanticSearchService.js");

    if (topK === undefined) {
      return service.semanticSearchPrepared(query, chunks);
    }

    if (minSimilarityScore === undefined) {
      return service.semanticSearchPrepared(query, chunks, topK);
    }

    return service.semanticSearchPrepared(
      query,
      chunks,
      topK,
      minSimilarityScore,
    );
  },
};

// Return a JSON response for errors that no route handled,
// without exposing stack traces or internal paths.
export function handleUnhandledError(
  error: unknown,
  _req: express.Request,
  res: express.Response,
  next: express.NextFunction,
) {
  // The response has already started, so let Express close the connection.
  if (res.headersSent) {
    return next(error);
  }

  const { type, status } = (error ?? {}) as {
    type?: unknown;
    status?: unknown;
  };

  if (type === "entity.parse.failed") {
    return res.status(400).json({
      success: false,
      error: "Invalid JSON in request body",
    });
  }

  if (type === "entity.too.large") {
    return res.status(413).json({
      success: false,
      error: "Request body is too large",
    });
  }

  // Other invalid requests, such as a malformed URL.
  if (typeof status === "number" && status >= 400 && status < 500) {
    return res.status(status).json({
      success: false,
      error: "Invalid request",
    });
  }

  console.error("Unhandled server error");

  return res.status(500).json({
    success: false,
    code: "INTERNAL_ERROR",
    error: "Internal server error",
  });
}

export function createApp(
  aiServices: AiServices = defaultAiServices,
  aiRequestsPerMinute = 30,
) {
  const app = express();

  // Limit requests to the routes that call the AI service.
  // All POST routes under /api/documents call it.
  const aiRateLimiter = rateLimit({
    windowMs: 60_000,
    limit: aiRequestsPerMinute,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      success: false,
      code: "RATE_LIMITED",
      error: "Too many requests. Please try again in a minute.",
    },
  });

  app.post("/api/documents/*path", aiRateLimiter);

  // Parse incoming JSON request bodies
  app.use(express.json({ limit: "1mb" }));

  // Configure document uploads in memory with a 5 MB size limit
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024 },
    defParamCharset: "utf8",
  });

  // Handle file upload errors before the route handler
  const handleDocumentUpload = (
    req: express.Request,
    res: express.Response,
    next: express.NextFunction,
  ) => {
    upload.single("file")(req, res, (error) => {
      if (error instanceof multer.MulterError) {
        if (error.code === "LIMIT_FILE_SIZE") {
          return res.status(413).json({
            success: false,
            code: "FILE_TOO_LARGE",
            error: "File size must not exceed 5 MB",
          });
        }

        return res.status(400).json({
          success: false,
          error: "File upload failed",
        });
      }

      if (error) {
        return res.status(400).json({
          success: false,
          error: "File upload failed",
        });
      }

      next();
    });
  };

  // Identify the document type and extract its text.
  async function extractDocumentText(
    file: Express.Multer.File,
  ): Promise<ExtractedDocument> {
    const extension = file.originalname.split(".").pop()?.toLowerCase();

    if (extension === "pdf") {
      if (file.mimetype !== "application/pdf") {
        throw new Error("Unsupported file type");
      }

      return extractTextFromPdf(file.buffer);
    }

    if (extension === "txt" || extension === "md") {
      const allowedMimeTypes = [
        "text/plain",
        "text/markdown",
        "application/octet-stream",
      ];

      if (!allowedMimeTypes.includes(file.mimetype)) {
        throw new Error("Unsupported file type");
      }

      return extractTextFromFile(file.buffer, extension);
    }

    if (extension === "docx") {
      const allowedMimeTypes = [
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "application/octet-stream",
      ];

      if (!allowedMimeTypes.includes(file.mimetype)) {
        throw new Error("Unsupported file type");
      }

      return extractTextFromFile(file.buffer, "docx");
    }

    throw new Error("Unsupported file type");
  }

  // Return the client error for a file problem, or undefined for other errors.
  function getDocumentInputError(error: unknown) {
    return error instanceof Error
      ? DOCUMENT_INPUT_ERRORS.get(error.message)
      : undefined;
  }

  // Return a consistent response when the document text is too long.
  function sendTextTooLong(res: express.Response) {
    return res.status(413).json({
      success: false,
      code: "TEXT_TOO_LONG",
      error: "Document text must not exceed 100,000 characters",
    });
  }

  // Return a consistent response when a document cannot be used yet.
  function sendDocumentNotReady(res: express.Response) {
    return res.status(409).json({
      success: false,
      code: "DOCUMENT_NOT_READY",
      error: "Document is not ready to use",
    });
  }

  // Check whether Gemini rejected a request because of quota or rate limits.
  function isAiQuotaError(error: unknown): boolean {
    return (
      typeof error === "object" &&
      error !== null &&
      "status" in error &&
      error.status === 429
    );
  }

  function isAiUnavailableError(error: unknown): boolean {
    if (typeof error !== "object" || error === null) {
      return false;
    }

    if ("status" in error && (error.status === 503 || error.status === 504)) {
      return true;
    }

    return isConnectionError(error);
  }

  // Return a consistent response when the AI service is unavailable.
  function sendAiError(res: express.Response, error: unknown, message: string) {
    if (isAiQuotaError(error)) {
      return res.status(503).json({
        success: false,
        code: "AI_QUOTA_EXCEEDED",
        error: "AI service quota exceeded. Please try again later.",
      });
    }

    if (isAiUnavailableError(error)) {
      return res.status(503).json({
        success: false,
        code: "AI_UNAVAILABLE",
        error: "AI service is temporarily unavailable. Please try again later.",
      });
    }

    console.error(message);

    return res.status(500).json({
      success: false,
      code: "INTERNAL_ERROR",
      error: message,
    });
  }

  // Check that the server is running
  app.get("/api/health", (_req, res) => {
    res.status(200).json({
      success: true,
      message: "Server is running",
    });
  });

  app.get("/api/documents", (_req, res) => {
    try {
      const documents = listDocuments();

      return res.status(200).json({
        success: true,
        documents,
      });
    } catch (error) {
      console.error("Failed to list documents");

      return res.status(500).json({
        success: false,
        error: "Failed to list documents",
      });
    }
  });

  // Retrieve the details of one document, without its full text
  app.get("/api/documents/:documentId", (req, res) => {
    try {
      const details = getDocumentDetails(req.params.documentId);

      if (!details) {
        return res.status(404).json({
          success: false,
          error: "Document not found",
        });
      }

      const { text: _text, ...document } = details;

      return res.status(200).json({
        success: true,
        document,
      });
    } catch (error) {
      console.error("Failed to retrieve document");

      return res.status(500).json({
        success: false,
        error: "Failed to retrieve document",
      });
    }
  });

  // Retrieve the question history of a previously indexed document
  app.get("/api/documents/:documentId/history", (req, res) => {
    try {
      const history = getDocumentHistory(req.params.documentId);

      if (!history) {
        return res.status(404).json({
          success: false,
          error: "Document not found",
        });
      }

      return res.status(200).json({
        success: true,
        history,
      });
    } catch (error) {
      console.error("Failed to retrieve document history");

      return res.status(500).json({
        success: false,
        error: "Failed to retrieve document history",
      });
    }
  });

  // Delete a previously indexed document
  app.delete("/api/documents/:documentId", (req, res) => {
    try {
      const deleted = deleteDocument(req.params.documentId);

      if (!deleted) {
        return res.status(404).json({
          success: false,
          error: "Document not found",
        });
      }

      return res.status(200).json({
        success: true,
        message: "Document deleted successfully",
      });
    } catch (error) {
      console.error("Failed to delete document");

      return res.status(500).json({
        success: false,
        error: "Failed to delete document",
      });
    }
  });

  // Generate a summary for submitted text
  app.post("/api/documents/summary", async (req, res) => {
    const { content } = req.body ?? {};

    if (typeof content !== "string" || content.trim() === "") {
      return res.status(400).json({
        success: false,
        error: "Content is required",
      });
    }

    if (content.length > MAX_DOCUMENT_TEXT_LENGTH) {
      return res.status(413).json({
        success: false,
        code: "TEXT_TOO_LONG",
        error: "Summary text must not exceed 100,000 characters",
      });
    }

    try {
      const summary = await aiServices.summarizeDocument(content);

      return res.status(200).json({
        success: true,
        summary,
      });
    } catch (error) {
      return sendAiError(res, error, "Failed to summarize document");
    }
  });

  // Generate a summary for a previously indexed document
  app.post("/api/documents/:documentId/summary", async (req, res) => {
    const { documentId } = req.params;

    try {
      const details = getDocumentDetails(documentId);

      if (!details) {
        return res.status(404).json({
          success: false,
          error: "Document not found",
        });
      }

      if (details.status !== "completed") {
        return sendDocumentNotReady(res);
      }

      // Older documents have no saved text, so use their chunks instead.
      const content =
        details.text ?? joinChunks(getDocument(documentId) ?? []);

      if (content.length > MAX_DOCUMENT_TEXT_LENGTH) {
        return sendTextTooLong(res);
      }

      const summary = await aiServices.summarizeDocument(content);

      return res.status(200).json({
        success: true,
        documentId,
        summary,
      });
    } catch (error) {
      return sendAiError(res, error, "Failed to summarize document");
    }
  });

  // Upload a supported document and generate a summary
  app.post("/api/documents/upload", handleDocumentUpload, async (req, res) => {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        error: "A document file is required",
      });
    }

    try {
      const document = await extractDocumentText(req.file);

      if (document.text.length > MAX_DOCUMENT_TEXT_LENGTH) {
        return sendTextTooLong(res);
      }

      const chunks = chunkDocument(document);
      const summary = await aiServices.summarizeDocument(
        chunks.map((chunk) => chunk.content).join("\n"),
      );

      return res.status(200).json({
        success: true,
        summary,
      });
    } catch (error) {
      const inputError = getDocumentInputError(error);

      if (inputError) {
        return res.status(400).json({ success: false, ...inputError });
      }

      return sendAiError(res, error, "Failed to process document");
    }
  });

  // Search an uploaded document or a previously indexed document
  app.post("/api/documents/search", handleDocumentUpload, async (req, res) => {
    const query = req.body?.query;
    const documentId = req.body?.documentId;

    if (typeof query !== "string" || !query.trim()) {
      return res.status(400).json({
        success: false,
        error: "Query is required",
      });
    }

    if (query.length > MAX_SEARCH_QUERY_LENGTH) {
      return res.status(413).json({
        success: false,
        error: "Search query must not exceed 2,000 characters",
      });
    }

    try {
      // Search a previously indexed document without uploading it again.
      if (typeof documentId === "string" && documentId.trim()) {
        const embeddedChunks = getDocument(documentId);

        if (!embeddedChunks) {
          return res.status(404).json({
            success: false,
            error: "Document not found",
          });
        }

        if (getDocumentStatus(documentId) !== "completed") {
          return sendDocumentNotReady(res);
        }

        const results = await aiServices.semanticSearchPrepared(
          query,
          embeddedChunks,
        );

        return res.status(200).json({
          success: true,
          query,
          documentId,
          results,
        });
      }

      // Search a document uploaded with this request.
      if (!req.file) {
        return res.status(400).json({
          success: false,
          error: "A supported document file or documentId is required",
        });
      }

      const document = await extractDocumentText(req.file);

      if (document.text.length > MAX_DOCUMENT_TEXT_LENGTH) {
        return sendTextTooLong(res);
      }

      const chunks = chunkDocument(document);
      const results = await aiServices.semanticSearch(query, chunks);

      return res.status(200).json({
        success: true,
        query,
        results,
      });
    } catch (error) {
      const inputError = getDocumentInputError(error);

      if (inputError) {
        return res.status(400).json({ success: false, ...inputError });
      }

      return sendAiError(res, error, "Failed to search document");
    }
  });

  // Ask a question about a previously indexed document using RAG
  app.post("/api/documents/ask", async (req, res) => {
    const { documentId, question } = req.body ?? {};

    if (typeof question !== "string" || !question.trim()) {
      return res.status(400).json({
        success: false,
        error: "Question is required",
      });
    }

    if (question.length > MAX_QUESTION_LENGTH) {
      return res.status(413).json({
        success: false,
        error: "Question must not exceed 2,000 characters",
      });
    }

    if (typeof documentId !== "string" || !documentId.trim()) {
      return res.status(400).json({
        success: false,
        error: "Document ID is required",
      });
    }

    try {
      const embeddedChunks = getDocument(documentId);

      if (!embeddedChunks) {
        return res.status(404).json({
          success: false,
          error: "Document not found",
        });
      }

      if (getDocumentStatus(documentId) !== "completed") {
        return sendDocumentNotReady(res);
      }

      console.log("[ask] Starting semantic search");

      const results = await aiServices.semanticSearchPrepared(
        question,
        embeddedChunks,
      );

      console.log(
        `[ask] Semantic search completed. Results: ${results.length}`,
      );

      // Return a fallback answer when no relevant chunks are found.
      if (results.length === 0) {
        const answer = NO_ANSWER_TEXT;

        addQuestionToHistory(documentId, question.trim(), answer, []);

        return res.status(200).json({
          success: true,
          documentId,
          question,
          answer,
          sources: [],
        });
      }

      console.log("[ask] Sending question to Gemini");

      const answer = await aiServices.answerQuestion(question, results);

      console.log("[ask] Gemini answer received");

      const sources = isNoAnswer(answer) ? [] : results;

      addQuestionToHistory(documentId, question.trim(), answer, sources);

      return res.status(200).json({
        success: true,
        documentId,
        question,
        answer,
        sources,
      });
    } catch (error) {
      return sendAiError(res, error, "Failed to answer question");
    }
  });

  // Upload a supported document, prepare its embeddings, and store it.
  app.post("/api/documents/index", handleDocumentUpload, async (req, res) => {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        error: "A document file is required",
      });
    }

    // Set only for a new document, so a failure can be saved in its status.
    let newDocumentId: string | undefined;

    try {
      const document = await extractDocumentText(req.file);

      if (document.text.length > MAX_DOCUMENT_TEXT_LENGTH) {
        return sendTextTooLong(res);
      }

      const chunks = chunkDocument(document);
      const replaceDocumentId = req.body?.replaceDocumentId;
      const details = { size: req.file.size, text: document.text };

      let documentId: string;
      let embeddedChunks: EmbeddedChunk[];

      if (typeof replaceDocumentId === "string" && replaceDocumentId.trim()) {
        const sendReplaceNotFound = () =>
          res.status(404).json({
            success: false,
            error: "Document to replace was not found",
          });

        // Check first, so the AI service is not called for a missing document.
        const currentStatus = getDocumentStatus(replaceDocumentId);

        if (!currentStatus) {
          return sendReplaceNotFound();
        }

        // Another request is still processing this document. Replacing it now
        // could mix the content of both versions.
        if (currentStatus === "pending" || currentStatus === "processing") {
          return sendDocumentNotReady(res);
        }

        // The previous version stays in place until the new one is ready.
        embeddedChunks = await aiServices.prepareChunks(chunks);

        const replaced = replaceDocument(
          replaceDocumentId,
          embeddedChunks,
          req.file.originalname,
          details,
        );

        // The document may have been deleted while the new one was processed.
        if (!replaced) {
          return sendReplaceNotFound();
        }

        documentId = replaceDocumentId;
      } else {
        documentId = createDocument(req.file.originalname, details);
        newDocumentId = documentId;

        setDocumentStatus(documentId, "processing");
        embeddedChunks = await aiServices.prepareChunks(chunks);

        // The document may have been deleted while it was being processed.
        if (!completeDocument(documentId, embeddedChunks)) {
          return res.status(404).json({
            success: false,
            error: "Document not found",
          });
        }
      }

      return res.status(201).json({
        success: true,
        documentId,
        message: "Document indexed successfully",
        chunksCount: embeddedChunks.length,
      });
    } catch (error) {
      if (newDocumentId) {
        try {
          setDocumentStatus(newDocumentId, "failed");
        } catch {
          // Keep the original error in the response.
          console.error("Failed to save document status");
        }
      }

      const inputError = getDocumentInputError(error);

      if (inputError) {
        return res.status(400).json({ success: false, ...inputError });
      }

      return sendAiError(res, error, "Failed to index document");
    }
  });

  // Must be registered last to catch errors from all routes above.
  app.use(handleUnhandledError);

  return app;
}

// Export the app so it can be tested without starting a server
const app = createApp();

export default app;
