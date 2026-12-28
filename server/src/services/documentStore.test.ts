import { beforeEach, describe, expect, it } from "vitest";
import {
  addQuestionToHistory,
  deleteDocument,
  getDocument,
  getDocumentHistory,
  listDocuments,
  replaceDocument,
  completeDocument,
  createDocument,
  failInterruptedDocuments,
  getDocumentDetails,
  getDocumentStatus,
  setDocumentStatus,
} from "./documentStore.js";
import type { DocumentDetails } from "./documentStore.js";
import type { EmbeddedChunk } from "./semanticSearchService.js";

// Create a document that is ready to use.
function saveDocument(
  chunks: EmbeddedChunk[],
  fileName: string,
  details?: DocumentDetails,
): string {
  const documentId = createDocument(fileName, details);
  completeDocument(documentId, chunks);
  return documentId;
}

describe("documentStore", () => {
  const chunks: EmbeddedChunk[] = [
    {
      index: 0,
      content: "The system sends email reminders.",
      embedding: [0.1, 0.2, 0.3],
    },
  ];

  beforeEach(() => {
    // Each test saves its own document with a unique ID.
  });

  it("should save a document and return its ID", () => {
    const documentId = saveDocument(chunks, "reminders.pdf");

    expect(documentId).toBeTruthy();
    expect(getDocument(documentId)).toEqual(chunks);
  });

  it("should return undefined for an unknown document ID", () => {
    expect(getDocument("unknown-document-id")).toBeUndefined();
  });

  it("should preserve embeddings when retrieving a document", () => {
    const documentId = saveDocument(chunks, "reminders.pdf");
    const savedChunks = getDocument(documentId);

    expect(savedChunks?.[0]?.embedding).toEqual([0.1, 0.2, 0.3]);
  });

  it("should replace an existing document's chunks", () => {
    const documentId = saveDocument(chunks, "reminders.pdf");

    const updatedChunks: EmbeddedChunk[] = [
      {
        index: 0,
        content: "The system sends SMS notifications.",
        embedding: [0.4, 0.5, 0.6],
      },
    ];

    const replaced = replaceDocument(
      documentId,
      updatedChunks,
      "reminders.pdf",
    );

    expect(replaced).toBe(true);
    expect(getDocument(documentId)).toEqual(updatedChunks);
  });

  it("should list saved documents with their metadata", () => {
    const documentId = saveDocument(chunks, "reminders.pdf");

    const documents = listDocuments();
    const savedDocument = documents.find(
      (document) => document.id === documentId,
    );

    expect(savedDocument).toBeDefined();
    expect(savedDocument?.fileName).toBe("reminders.pdf");
    expect(savedDocument?.createdAt).toBeTruthy();
    expect(Number.isNaN(Date.parse(savedDocument!.createdAt))).toBe(false);
    expect(savedDocument).not.toHaveProperty("chunks");
  });

  it("should list newer documents before older documents", async () => {
    const firstId = saveDocument(chunks, "first.pdf");

    await new Promise((resolve) => setTimeout(resolve, 5));

    const secondId = saveDocument(chunks, "second.pdf");
    const documents = listDocuments();

    expect(
      documents.findIndex((document) => document.id === secondId),
    ).toBeLessThan(documents.findIndex((document) => document.id === firstId));
  });

  it("should delete an existing document", () => {
    const documentId = saveDocument(chunks, "to-delete.pdf");

    const deleted = deleteDocument(documentId);

    expect(deleted).toBe(true);
    expect(getDocument(documentId)).toBeUndefined();
    expect(listDocuments().some((document) => document.id === documentId)).toBe(
      false,
    );
  });

  it("should return false when deleting an unknown document ID", () => {
    const existingId = saveDocument(chunks, "keep.pdf");

    const deleted = deleteDocument("unknown-document-id");

    expect(deleted).toBe(false);
    expect(getDocument(existingId)).toEqual(chunks);
  });

  it("should preserve document ID and metadata when replacing chunks", () => {
    const documentId = saveDocument(chunks, "reminders.pdf");
    const originalDocument = listDocuments().find(
      (document) => document.id === documentId,
    );

    const updatedChunks: EmbeddedChunk[] = [
      {
        index: 0,
        content: "Updated document content.",
        embedding: [0.7, 0.8, 0.9],
      },
    ];

    replaceDocument(documentId, updatedChunks, "reminders.pdf");

    const documents = listDocuments();
    const updatedDocument = documents.find(
      (document) => document.id === documentId,
    );

    expect(updatedDocument?.id).toBe(originalDocument?.id);
    expect(updatedDocument?.fileName).toBe(originalDocument?.fileName);
    expect(updatedDocument?.createdAt).toBe(originalDocument?.createdAt);
    expect(updatedDocument?.updatedAt).not.toBe(originalDocument?.updatedAt);
    expect(
      documents.filter((document) => document.id === documentId),
    ).toHaveLength(1);
  });

  it("should return false when replacing an unknown document", () => {
    const existingId = saveDocument(chunks, "keep.pdf");

    const replaced = replaceDocument(
      "unknown-document-id",
      [
        {
          index: 0,
          content: "New content.",
          embedding: [0.4, 0.5, 0.6],
        },
      ],
      "new-document.pdf",
    );

    expect(replaced).toBe(false);
    expect(getDocument(existingId)).toEqual(chunks);
  });

  it("should save a question and answer in document history", () => {
    const documentId = saveDocument(chunks, "reminders.pdf");

    const savedItem = addQuestionToHistory(
      documentId,
      "What does the system send?",
      "The system sends email reminders.",
      [
        {
          index: 0,
          content: "The system sends email reminders.",
          score: 0.95,
        },
      ],
    );

    const history = getDocumentHistory(documentId);

    expect(savedItem).toBeDefined();
    expect(savedItem?.id).toBeTruthy();
    expect(history).toHaveLength(1);
    expect(history?.[0]?.question).toBe("What does the system send?");
    expect(history?.[0]?.answer).toBe("The system sends email reminders.");
    expect(history?.[0]?.sources).toEqual([
      {
        index: 0,
        content: "The system sends email reminders.",
        score: 0.95,
      },
    ]);
  });

  it("should return history from newest to oldest", () => {
    const documentId = saveDocument(chunks, "reminders.pdf");

    addQuestionToHistory(documentId, "First question", "First answer", []);
    addQuestionToHistory(documentId, "Second question", "Second answer", []);

    const history = getDocumentHistory(documentId);

    expect(history?.[0]?.question).toBe("Second question");
    expect(history?.[1]?.question).toBe("First question");
  });

  it("should keep only the 50 newest history items", () => {
    const documentId = saveDocument(chunks, "reminders.pdf");

    for (let i = 1; i <= 51; i++) {
      addQuestionToHistory(documentId, `Question ${i}`, `Answer ${i}`, []);
    }

    const history = getDocumentHistory(documentId);

    expect(history).toHaveLength(50);
    expect(history?.[0]?.question).toBe("Question 51");
    expect(history?.[49]?.question).toBe("Question 2");
  });

  it("should preserve history when replacing a document", () => {
    const documentId = saveDocument(chunks, "reminders.pdf");

    addQuestionToHistory(
      documentId,
      "Existing question",
      "Existing answer",
      [],
    );

    replaceDocument(documentId, chunks, "reminders.pdf");

    const history = getDocumentHistory(documentId);

    expect(history).toHaveLength(1);
    expect(history?.[0]?.question).toBe("Existing question");
  });

  it("should update the file name when replacing a document", () => {
    const documentId = saveDocument(chunks, "old-name.pdf");

    replaceDocument(documentId, chunks, "new-name.pdf");

    const updatedDocument = listDocuments().find(
      (document) => document.id === documentId,
    );

    expect(updatedDocument?.fileName).toBe("new-name.pdf");
  });

  it("should move a document from pending to processing to completed", () => {
    const documentId = createDocument("report.pdf");
    expect(getDocumentStatus(documentId)).toBe("pending");
    expect(getDocument(documentId)).toEqual([]);

    expect(setDocumentStatus(documentId, "processing")).toBe(true);
    expect(getDocumentStatus(documentId)).toBe("processing");

    expect(completeDocument(documentId, chunks)).toBe(true);
    expect(getDocumentStatus(documentId)).toBe("completed");
    expect(getDocument(documentId)).toEqual(chunks);
  });

  it("should not restore a document deleted during processing", () => {
    const documentId = createDocument("report.pdf");
    deleteDocument(documentId);

    expect(completeDocument(documentId, chunks)).toBe(false);
    expect(setDocumentStatus(documentId, "failed")).toBe(false);
    expect(getDocumentStatus(documentId)).toBeUndefined();
  });

  it("should mark only unfinished documents as failed after a restart", () => {
    const pendingId = createDocument("pending.pdf");
    const processingId = createDocument("processing.pdf");
    const completedId = saveDocument(chunks, "completed.pdf");
    setDocumentStatus(processingId, "processing");

    failInterruptedDocuments();

    expect(getDocumentStatus(pendingId)).toBe("failed");
    expect(getDocumentStatus(processingId)).toBe("failed");
    expect(getDocumentStatus(completedId)).toBe("completed");
  });

  it("should return one document with its text but without its chunks", () => {
    const documentId = saveDocument(chunks, "report.pdf", {
      size: 1234,
      text: "Full document text",
    });

    const details = getDocumentDetails(documentId);

    expect(details).toMatchObject({
      id: documentId,
      fileName: "report.pdf",
      status: "completed",
      text: "Full document text",
    });
    expect(details).not.toHaveProperty("chunks");
    expect(details).not.toHaveProperty("history");
    expect(getDocumentDetails("unknown-document-id")).toBeUndefined();
  });

  it("should not treat built-in object names as documents", () => {
    expect(getDocumentDetails("constructor")).toBeUndefined();
    expect(getDocumentHistory("constructor")).toBeUndefined();
    expect(deleteDocument("constructor")).toBe(false);
  });

  it("should list the file details without the full text", () => {
    const documentId = saveDocument(chunks, "Report.PDF", {
      size: 1234,
      text: "Full document text",
    });

    const savedDocument = listDocuments().find(
      (document) => document.id === documentId,
    );

    expect(savedDocument).toMatchObject({
      fileType: "pdf",
      status: "completed",
      size: 1234,
    });
    expect(savedDocument).not.toHaveProperty("text");
  });

  it("should update the file details when replacing a document", () => {
    const documentId = saveDocument(chunks, "old.pdf", {
      size: 100,
      text: "Old text",
    });

    replaceDocument(documentId, chunks, "new.docx", {
      size: 200,
      text: "New text",
    });

    expect(
      listDocuments().find((document) => document.id === documentId),
    ).toMatchObject({ fileType: "docx", status: "completed", size: 200 });
  });

  it("should use an unknown file type when the name has no extension", () => {
    const documentId = saveDocument(chunks, "README");

    expect(
      listDocuments().find((document) => document.id === documentId),
    ).toMatchObject({ fileType: "unknown", size: null });
  });
});
