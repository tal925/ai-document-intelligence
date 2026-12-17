import { randomUUID } from "node:crypto";
import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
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

export interface StoredDocument {
  id: string;
  fileName: string;
  createdAt: string;
  updatedAt: string;
  chunks: EmbeddedChunk[];
  history: QuestionHistoryItem[];
}

const MAX_HISTORY_ITEMS = 50;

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
  const documents: Record<string, StoredDocument> = {};
  let migrated = false;

  for (const [id, value] of Object.entries(parsed)) {
    if (Array.isArray(value)) {
      documents[id] = {
        id,
        fileName: "Untitled document",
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

      if (
        typeof stored.updatedAt !== "string" ||
        !Array.isArray(stored.history)
      ) {
        migrated = true;
      }

      documents[id] = {
        id,
        fileName:
          typeof stored.fileName === "string"
            ? stored.fileName
            : "Untitled document",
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

function writeDocuments(documents: Record<string, StoredDocument>): void {
  writeFileSync(storageFile, JSON.stringify(documents, null, 2), "utf-8");
}

export function saveDocument(
  chunks: EmbeddedChunk[],
  fileName = "Untitled document",
): string {
  const id = randomUUID();
  const documents = readDocuments();
  const now = new Date().toISOString();

  documents[id] = {
    id,
    fileName,
    createdAt: now,
    updatedAt: now,
    chunks,
    history: [],
  };

  writeDocuments(documents);
  return id;
}

export function replaceDocument(
  documentId: string,
  chunks: EmbeddedChunk[],
  fileName: string,
): boolean {
  const documents = readDocuments();
  const existingDocument = documents[documentId];
  if (!existingDocument) return false;

  documents[documentId] = {
    ...existingDocument,
    fileName,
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

export function listDocuments(): Omit<StoredDocument, "chunks" | "history">[] {
  return Object.values(readDocuments())
    .map(({ id, fileName, createdAt, updatedAt }) => ({
      id,
      fileName,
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
