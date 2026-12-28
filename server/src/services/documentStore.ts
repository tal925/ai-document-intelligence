import { randomUUID } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { EmbeddedChunk, SearchResult } from "./semanticSearchService.js";

export interface QuestionHistoryItem {
  id: string;
  question: string;
  answer: string;
  sources: SearchResult[];
  createdAt: string;
}

export type DocumentStatus = "pending" | "processing" | "completed" | "failed";

// Details of the uploaded file. Null means the value is unknown,
// as in documents saved before these fields existed.
export interface DocumentDetails {
  size: number | null;
  text: string | null;
}

export interface StoredDocument extends DocumentDetails {
  id: string;
  fileName: string;
  fileType: string;
  status: DocumentStatus;
  createdAt: string;
  updatedAt: string;
  chunks: EmbeddedChunk[];
  history: QuestionHistoryItem[];
}

const MAX_HISTORY_ITEMS = 50;

const DOCUMENT_STATUSES: readonly unknown[] = [
  "pending",
  "processing",
  "completed",
  "failed",
] satisfies DocumentStatus[];

const UNKNOWN_DETAILS: DocumentDetails = { size: null, text: null };

// Get the file type from the file name, for example "pdf".
function getFileType(fileName: string): string {
  const dotIndex = fileName.lastIndexOf(".");

  return dotIndex === -1
    ? "unknown"
    : fileName.slice(dotIndex + 1).toLowerCase() || "unknown";
}

const currentDirectory = dirname(fileURLToPath(import.meta.url));
const dataDirectory = join(currentDirectory, "../../../data");
const storageFile =
  process.env.DOCUMENT_STORE_PATH ?? join(dataDirectory, "documents.json");

if (!existsSync(dataDirectory)) {
  mkdirSync(dataDirectory, { recursive: true });
}

if (!existsSync(storageFile)) {
  writeFileSync(storageFile, JSON.stringify({}, null, 2), "utf-8");
}

function readDocuments(): Record<string, StoredDocument> {
  const content = readFileSync(storageFile, "utf-8");
  const parsed = JSON.parse(content) as Record<string, unknown>;
  // Without a prototype, an ID such as "constructor" is not found by mistake.
  const documents: Record<string, StoredDocument> = Object.create(null);
  let migrated = false;

  for (const [id, value] of Object.entries(parsed)) {
    if (Array.isArray(value)) {
      documents[id] = {
        id,
        fileName: "Untitled document",
        fileType: "unknown",
        status: "completed",
        ...UNKNOWN_DETAILS,
        createdAt: new Date(0).toISOString(),
        updatedAt: new Date(0).toISOString(),
        chunks: value as EmbeddedChunk[],
        history: [],
      };
      migrated = true;
      continue;
    }

    if (
      typeof value === "object" &&
      value !== null &&
      "chunks" in value &&
      Array.isArray(value.chunks)
    ) {
      const stored = value as Partial<StoredDocument>;

      const createdAt =
        typeof stored.createdAt === "string"
          ? stored.createdAt
          : new Date(0).toISOString();

      const updatedAt =
        typeof stored.updatedAt === "string" ? stored.updatedAt : createdAt;

      const fileName =
        typeof stored.fileName === "string"
          ? stored.fileName
          : "Untitled document";

      // Documents saved before statuses existed are ready to use.
      const hasStatus = DOCUMENT_STATUSES.includes(stored.status);

      if (
        typeof stored.updatedAt !== "string" ||
        !Array.isArray(stored.history) ||
        !hasStatus ||
        typeof stored.fileType !== "string"
      ) {
        migrated = true;
      }

      documents[id] = {
        id,
        fileName,
        fileType:
          typeof stored.fileType === "string"
            ? stored.fileType
            : getFileType(fileName),
        status: hasStatus ? (stored.status as DocumentStatus) : "completed",
        size: typeof stored.size === "number" ? stored.size : null,
        text: typeof stored.text === "string" ? stored.text : null,
        createdAt,
        updatedAt,
        chunks: stored.chunks as EmbeddedChunk[],
        history: Array.isArray(stored.history) ? stored.history : [],
      };
      continue;
    }

    throw new Error(`Invalid stored document format for ID: ${id}`);
  }

  if (migrated) {
    writeDocuments(documents);
  }

  return documents;
}

// Write to a temporary file first, so an interrupted write
// cannot damage the existing documents.
function writeDocuments(documents: Record<string, StoredDocument>): void {
  const temporaryFile = `${storageFile}.tmp`;

  writeFileSync(temporaryFile, JSON.stringify(documents, null, 2), "utf-8");
  renameSync(temporaryFile, storageFile);
}

// Save a new document that is waiting to be processed.
export function createDocument(
  fileName: string,
  details: DocumentDetails = UNKNOWN_DETAILS,
): string {
  const id = randomUUID();
  const documents = readDocuments();
  const now = new Date().toISOString();

  documents[id] = {
    id,
    fileName,
    fileType: getFileType(fileName),
    status: "pending",
    size: details.size,
    text: details.text,
    createdAt: now,
    updatedAt: now,
    chunks: [],
    history: [],
  };

  writeDocuments(documents);
  return id;
}

export function getDocumentStatus(
  documentId: string,
): DocumentStatus | undefined {
  return readDocuments()[documentId]?.status;
}

// Return false when the document does not exist, for example if it was deleted.
export function setDocumentStatus(
  documentId: string,
  status: DocumentStatus,
): boolean {
  const documents = readDocuments();
  const document = documents[documentId];
  if (!document) return false;

  document.status = status;

  writeDocuments(documents);
  return true;
}

// Save the processed chunks and mark the document as ready to use.
export function completeDocument(
  documentId: string,
  chunks: EmbeddedChunk[],
): boolean {
  const documents = readDocuments();
  const document = documents[documentId];
  if (!document) return false;

  document.chunks = chunks;
  document.status = "completed";
  document.updatedAt = new Date().toISOString();

  writeDocuments(documents);
  return true;
}

// Processing does not continue after a restart, so mark unfinished documents
// as failed. Call this only when the server starts.
export function failInterruptedDocuments(): void {
  const documents = readDocuments();
  const interrupted = Object.values(documents).filter(
    ({ status }) => status === "pending" || status === "processing",
  );

  if (interrupted.length === 0) return;

  for (const document of interrupted) {
    document.status = "failed";
  }

  writeDocuments(documents);
}

export function replaceDocument(
  documentId: string,
  chunks: EmbeddedChunk[],
  fileName: string,
  details: DocumentDetails = UNKNOWN_DETAILS,
): boolean {
  const documents = readDocuments();
  const existingDocument = documents[documentId];
  if (!existingDocument) return false;

  documents[documentId] = {
    ...existingDocument,
    fileName,
    fileType: getFileType(fileName),
    status: "completed",
    size: details.size,
    text: details.text,
    updatedAt: new Date().toISOString(),
    chunks,
  };

  writeDocuments(documents);
  return true;
}

export function getDocument(documentId: string): EmbeddedChunk[] | undefined {
  return readDocuments()[documentId]?.chunks;
}

export function addQuestionToHistory(
  documentId: string,
  question: string,
  answer: string,
  sources: SearchResult[],
): QuestionHistoryItem | undefined {
  const documents = readDocuments();
  const document = documents[documentId];

  if (!document) return undefined;

  const historyItem: QuestionHistoryItem = {
    id: randomUUID(),
    question,
    answer,
    sources,
    createdAt: new Date().toISOString(),
  };

  document.history = [...document.history, historyItem].slice(
    -MAX_HISTORY_ITEMS,
  );

  writeDocuments(documents);
  return historyItem;
}

export function getDocumentHistory(
  documentId: string,
): QuestionHistoryItem[] | undefined {
  const document = readDocuments()[documentId];

  if (!document) return undefined;

  return [...document.history].reverse();
}

// Get one document with its text, without the chunks and history.
export function getDocumentDetails(
  documentId: string,
): Omit<StoredDocument, "chunks" | "history"> | undefined {
  const document = readDocuments()[documentId];
  if (!document) return undefined;

  const { chunks: _chunks, history: _history, ...details } = document;
  return details;
}

// The full text is left out to keep the list response small.
export function listDocuments(): Omit<
  StoredDocument,
  "chunks" | "history" | "text"
>[] {
  return Object.values(readDocuments())
    .map(({ id, fileName, fileType, status, size, createdAt, updatedAt }) => ({
      id,
      fileName,
      fileType,
      status,
      size,
      createdAt,
      updatedAt,
    }))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export function deleteDocument(documentId: string): boolean {
  const documents = readDocuments();
  if (!documents[documentId]) return false;

  delete documents[documentId];
  writeDocuments(documents);
  return true;
}
