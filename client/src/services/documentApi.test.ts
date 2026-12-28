import { afterEach, describe, expect, it, vi } from "vitest";
import {
  askDocument,
  deleteDocument,
  indexDocument,
  listDocuments,
  searchDocument,
  summarizeDocument,
} from "./documentApi.js";

describe("documentApi", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  describe("listDocuments", () => {
    it("should fetch and return the document list", async () => {
      const responseData = {
        success: true,
        documents: [
          {
            id: "doc-123",
            fileName: "policy.pdf",
            createdAt: "2026-10-22T10:00:00.000Z",
          },
        ],
      };

      const fetchMock = vi.fn().mockResolvedValue(
        new Response(JSON.stringify(responseData), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      );

      vi.stubGlobal("fetch", fetchMock);

      const result = await listDocuments();

      expect(fetchMock).toHaveBeenCalledWith("/api/documents");
      expect(result).toEqual(responseData);
    });

    it("should throw the server error message when listing fails", async () => {
      vi.stubGlobal(
        "fetch",
        vi.fn().mockResolvedValue(
          new Response(
            JSON.stringify({
              success: false,
              error: "Failed to list documents",
            }),
            {
              status: 500,
              headers: { "Content-Type": "application/json" },
            },
          ),
        ),
      );

      await expect(listDocuments()).rejects.toThrow("Failed to list documents");
    });

    describe("deleteDocument", () => {
      it("should send a DELETE request for the document", async () => {
        const fetchMock = vi.fn().mockResolvedValue(
          new Response(
            JSON.stringify({
              success: true,
              message: "Document deleted successfully",
            }),
            {
              status: 200,
              headers: { "Content-Type": "application/json" },
            },
          ),
        );

        vi.stubGlobal("fetch", fetchMock);

        await expect(deleteDocument("doc-123")).resolves.toBeUndefined();

        expect(fetchMock).toHaveBeenCalledWith("/api/documents/doc-123", {
          method: "DELETE",
        });
      });

      it("should throw the server error message when deletion fails", async () => {
        vi.stubGlobal(
          "fetch",
          vi.fn().mockResolvedValue(
            new Response(
              JSON.stringify({
                success: false,
                error: "Document not found",
              }),
              {
                status: 404,
                headers: { "Content-Type": "application/json" },
              },
            ),
          ),
        );

        await expect(deleteDocument("missing-doc")).rejects.toThrow(
          "Document not found",
        );
      });
    });
  });

  describe("askDocument", () => {
    it("should send the question and return the answer", async () => {
      const responseData = {
        success: true,
        documentId: "doc-123",
        question: "What is the policy?",
        answer: "Employees can work remotely.",
        sources: [],
      };

      const fetchMock = vi.fn().mockResolvedValue(
        new Response(JSON.stringify(responseData), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      );

      vi.stubGlobal("fetch", fetchMock);

      const result = await askDocument("doc-123", "What is the policy?");

      expect(fetchMock).toHaveBeenCalledWith(
        "/api/documents/ask",
        expect.objectContaining({
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            documentId: "doc-123",
            question: "What is the policy?",
          }),
        }),
      );

      expect(result).toEqual(responseData);
    });

    it("should throw the server error message", async () => {
      vi.stubGlobal(
        "fetch",
        vi.fn().mockResolvedValue(
          new Response(
            JSON.stringify({
              success: false,
              error: "Document not found",
            }),
            {
              status: 404,
              headers: { "Content-Type": "application/json" },
            },
          ),
        ),
      );

      await expect(
        askDocument("missing-doc", "What is inside?"),
      ).rejects.toThrow("Document not found");
    });

    it("should use a fallback when the error response is invalid JSON", async () => {
      vi.stubGlobal(
        "fetch",
        vi
          .fn()
          .mockResolvedValue(new Response("Invalid response", { status: 500 })),
      );

      await expect(askDocument("doc-123", "Question")).rejects.toThrow(
        "An unexpected error occurred. Please try again later.",
      );
    });

    it("should use a fallback when the error message is missing", async () => {
      vi.stubGlobal(
        "fetch",
        vi.fn().mockResolvedValue(
          new Response(JSON.stringify({ success: false }), {
            status: 500,
            headers: { "Content-Type": "application/json" },
          }),
        ),
      );

      await expect(askDocument("doc-123", "Question")).rejects.toThrow(
        "An unexpected error occurred. Please try again later.",
      );
    });
  });

  describe("summarizeDocument", () => {
    it("should request a summary by document ID", async () => {
      const responseData = {
        success: true,
        documentId: "doc/123",
        summary: "Short summary",
      };
      const fetchMock = vi
        .fn()
        .mockResolvedValue(Response.json(responseData));
      vi.stubGlobal("fetch", fetchMock);

      const result = await summarizeDocument("doc/123");

      expect(fetchMock).toHaveBeenCalledWith(
        "/api/documents/doc%2F123/summary",
        { method: "POST" },
      );
      expect(result).toEqual(responseData);
    });

    it("should throw the server error with its status and code", async () => {
      vi.stubGlobal(
        "fetch",
        vi.fn().mockResolvedValue(
          Response.json(
            {
              success: false,
              code: "AI_UNAVAILABLE",
              error: "AI service is temporarily unavailable",
            },
            { status: 503 },
          ),
        ),
      );

      await expect(summarizeDocument("doc-123")).rejects.toMatchObject({
        message: "AI service is temporarily unavailable",
        status: 503,
        code: "AI_UNAVAILABLE",
      });
    });
  });

  describe("searchDocument", () => {
    it("should send the query and return the results", async () => {
      const responseData = {
        success: true,
        query: "remote work",
        documentId: "doc-123",
        results: [{ index: 0, content: "Two days a week.", score: 0.9 }],
      };
      const fetchMock = vi
        .fn()
        .mockResolvedValue(Response.json(responseData));
      vi.stubGlobal("fetch", fetchMock);

      const result = await searchDocument("doc-123", "remote work");

      expect(fetchMock).toHaveBeenCalledWith("/api/documents/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ documentId: "doc-123", query: "remote work" }),
      });
      expect(result).toEqual(responseData);
    });

    it("should throw the server error with its status and code", async () => {
      vi.stubGlobal(
        "fetch",
        vi.fn().mockResolvedValue(
          Response.json(
            {
              success: false,
              code: "DOCUMENT_NOT_READY",
              error: "Document is not ready to use",
            },
            { status: 409 },
          ),
        ),
      );

      await expect(searchDocument("doc-123", "test")).rejects.toMatchObject({
        message: "Document is not ready to use",
        status: 409,
        code: "DOCUMENT_NOT_READY",
      });
    });
  });

  describe("indexDocument", () => {
    it("should upload the file and return the indexing result", async () => {
      const responseData = {
        success: true,
        documentId: "doc-456",
        message: "Document indexed successfully",
        chunksCount: 3,
      };

      const fetchMock = vi.fn().mockResolvedValue(
        new Response(JSON.stringify(responseData), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      );

      vi.stubGlobal("fetch", fetchMock);

      const file = new File(["Document content"], "document.txt", {
        type: "text/plain",
      });

      const result = await indexDocument(file);

      expect(fetchMock).toHaveBeenCalledTimes(1);

      const [url, options] = fetchMock.mock.calls[0] as [string, RequestInit];

      expect(url).toBe("/api/documents/index");
      expect(options.method).toBe("POST");
      expect(options.body).toBeInstanceOf(FormData);
      expect((options.body as FormData).get("file")).toBe(file);
      expect(result).toEqual(responseData);
    });

    it("should throw the server error message when indexing fails", async () => {
      vi.stubGlobal(
        "fetch",
        vi.fn().mockResolvedValue(
          new Response(
            JSON.stringify({
              success: false,
              error: "Unsupported file type",
            }),
            {
              status: 400,
              headers: { "Content-Type": "application/json" },
            },
          ),
        ),
      );

      const file = new File(["content"], "document.exe");

      await expect(indexDocument(file)).rejects.toThrow(
        "Unsupported file type",
      );
    });
  });
});
