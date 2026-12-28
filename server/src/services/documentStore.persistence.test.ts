import { spawnSync } from "node:child_process";
import {
  mkdtempSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { pathToFileURL } from "node:url";

describe("documentStore persistence", () => {
  it("should preserve documents after the store module is loaded again", () => {
    const temporaryDirectory = mkdtempSync(
      join(tmpdir(), "document-store-test-"),
    );
    const storageFile = join(temporaryDirectory, "documents.json");

    try {
      const storeModule = pathToFileURL(
        resolve("server/src/services/documentStore.ts"),
      ).href;

      const saveResult = spawnSync(
        process.execPath,
        [
          "--import",
          "tsx",
          "--input-type=module",
          "-e",
          `
            const store = await import(${JSON.stringify(storeModule)});
            const id = store.createDocument("persistent.txt");
            store.completeDocument(id, [
              {
                index: 0,
                content: "Persistent test document",
                embedding: [0.1, 0.2, 0.3]
              }
            ]);
            console.log(id);
          `,
        ],
        {
          encoding: "utf-8",
          env: {
            ...process.env,
            DOCUMENT_STORE_PATH: storageFile,
          },
        },
      );

      expect(saveResult.status, saveResult.stderr).toBe(0);

      const documentId = saveResult.stdout.trim();
      expect(documentId).toBeTruthy();

      const readResult = spawnSync(
        process.execPath,
        [
          "--import",
          "tsx",
          "--input-type=module",
          "-e",
          `
            const store = await import(${JSON.stringify(storeModule)});
            const document = store.getDocument(${JSON.stringify(documentId)});
            console.log(JSON.stringify(document));
          `,
        ],
        {
          encoding: "utf-8",
          env: {
            ...process.env,
            DOCUMENT_STORE_PATH: storageFile,
          },
        },
      );

      expect(readResult.status, readResult.stderr).toBe(0);
      expect(JSON.parse(readResult.stdout.trim())).toEqual([
        {
          index: 0,
          content: "Persistent test document",
          embedding: [0.1, 0.2, 0.3],
        },
      ]);
    } finally {
      rmSync(temporaryDirectory, { recursive: true, force: true });
    }
  });

  it("should keep a document deleted after the store module is loaded again", () => {
    const temporaryDirectory = mkdtempSync(
      join(tmpdir(), "document-store-delete-test-"),
    );
    const storageFile = join(temporaryDirectory, "documents.json");

    try {
      const storeModule = pathToFileURL(
        resolve("server/src/services/documentStore.ts"),
      ).href;

      const deleteResult = spawnSync(
        process.execPath,
        [
          "--import",
          "tsx",
          "--input-type=module",
          "-e",
          `
            const store = await import(${JSON.stringify(storeModule)});
            const id = store.createDocument("delete.txt");
            const deleted = store.deleteDocument(id);
            console.log(JSON.stringify({ id, deleted }));
          `,
        ],
        {
          encoding: "utf-8",
          env: {
            ...process.env,
            DOCUMENT_STORE_PATH: storageFile,
          },
        },
      );

      expect(deleteResult.status, deleteResult.stderr).toBe(0);

      const { id: documentId, deleted } = JSON.parse(
        deleteResult.stdout.trim(),
      );

      expect(deleted).toBe(true);
      expect(documentId).toBeTruthy();

      const readResult = spawnSync(
        process.execPath,
        [
          "--import",
          "tsx",
          "--input-type=module",
          "-e",
          `
            const store = await import(${JSON.stringify(storeModule)});
            console.log(JSON.stringify({
              document: store.getDocument(${JSON.stringify(documentId)}) ?? null,
              documents: store.listDocuments()
            }));
          `,
        ],
        {
          encoding: "utf-8",
          env: {
            ...process.env,
            DOCUMENT_STORE_PATH: storageFile,
          },
        },
      );

      expect(readResult.status, readResult.stderr).toBe(0);
      expect(JSON.parse(readResult.stdout.trim())).toEqual({
        document: null,
        documents: [],
      });
    } finally {
      rmSync(temporaryDirectory, { recursive: true, force: true });
    }
  });

  it("should store file details and convert older documents", () => {
    const temporaryDirectory = mkdtempSync(
      join(tmpdir(), "document-store-migration-test-"),
    );
    const storageFile = join(temporaryDirectory, "documents.json");
    const chunks = [{ index: 0, content: "Old content", embedding: [0.1] }];
    const createdAt = "2026-01-01T00:00:00.000Z";

    try {
      writeFileSync(
        storageFile,
        JSON.stringify({
          "chunks-only": chunks,
          "without-details": {
            id: "without-details",
            fileName: "old.docx",
            createdAt,
            updatedAt: createdAt,
            chunks,
            history: [],
          },
        }),
        "utf-8",
      );

      const storeModule = pathToFileURL(
        resolve("server/src/services/documentStore.ts"),
      ).href;

      const result = spawnSync(
        process.execPath,
        [
          "--import",
          "tsx",
          "--input-type=module",
          "-e",
          `
            const store = await import(${JSON.stringify(storeModule)});
            const id = store.createDocument("new.txt", {
              size: 8,
              text: "New text"
            });
            console.log(id);
          `,
        ],
        {
          encoding: "utf-8",
          env: {
            ...process.env,
            DOCUMENT_STORE_PATH: storageFile,
          },
        },
      );

      expect(result.status, result.stderr).toBe(0);

      const stored = JSON.parse(readFileSync(storageFile, "utf-8"));

      expect(stored["chunks-only"]).toMatchObject({
        fileType: "unknown",
        status: "completed",
        size: null,
        text: null,
        chunks,
      });
      expect(stored["without-details"]).toEqual({
        id: "without-details",
        fileName: "old.docx",
        fileType: "docx",
        status: "completed",
        size: null,
        text: null,
        createdAt,
        updatedAt: createdAt,
        chunks,
        history: [],
      });
      expect(stored[result.stdout.trim()]).toMatchObject({
        fileType: "txt",
        status: "pending",
        size: 8,
        text: "New text",
      });
    } finally {
      rmSync(temporaryDirectory, { recursive: true, force: true });
    }
  });

  it("should keep the existing documents when a write fails", () => {
    const temporaryDirectory = mkdtempSync(
      join(tmpdir(), "document-store-safe-write-test-"),
    );
    const storageFile = join(temporaryDirectory, "documents.json");

    try {
      writeFileSync(storageFile, "{}", "utf-8");
      // A directory in place of the temporary file makes the write fail.
      mkdirSync(`${storageFile}.tmp`);

      const storeModule = pathToFileURL(
        resolve("server/src/services/documentStore.ts"),
      ).href;

      const result = spawnSync(
        process.execPath,
        [
          "--import",
          "tsx",
          "--input-type=module",
          "-e",
          `
            const store = await import(${JSON.stringify(storeModule)});
            store.createDocument("new.txt");
          `,
        ],
        {
          encoding: "utf-8",
          env: {
            ...process.env,
            DOCUMENT_STORE_PATH: storageFile,
          },
        },
      );

      expect(result.status).not.toBe(0);
      expect(readFileSync(storageFile, "utf-8")).toBe("{}");
    } finally {
      rmSync(temporaryDirectory, { recursive: true, force: true });
    }
  });

  it("should fail when the storage file contains invalid JSON", () => {
    const temporaryDirectory = mkdtempSync(
      join(tmpdir(), "document-store-corrupt-test-"),
    );
    const storageFile = join(temporaryDirectory, "documents.json");

    try {
      writeFileSync(storageFile, "{ invalid json }", "utf-8");

      const storeModule = pathToFileURL(
        resolve("server/src/services/documentStore.ts"),
      ).href;

      const result = spawnSync(
        process.execPath,
        [
          "--import",
          "tsx",
          "--input-type=module",
          "-e",
          `
          const store = await import(${JSON.stringify(storeModule)});
          store.listDocuments();
        `,
        ],
        {
          encoding: "utf-8",
          env: {
            ...process.env,
            DOCUMENT_STORE_PATH: storageFile,
          },
        },
      );

      expect(result.status).not.toBe(0);
      expect(result.stderr).toContain("SyntaxError");
    } finally {
      rmSync(temporaryDirectory, { recursive: true, force: true });
    }
  });

  it("should fail when writing to the storage file is not possible", () => {
    const temporaryDirectory = mkdtempSync(
      join(tmpdir(), "document-store-write-error-test-"),
    );
    const storageDirectory = join(temporaryDirectory, "documents.json");

    try {
      mkdirSync(storageDirectory);

      const storeModule = pathToFileURL(
        resolve("server/src/services/documentStore.ts"),
      ).href;

      const result = spawnSync(
        process.execPath,
        [
          "--import",
          "tsx",
          "--input-type=module",
          "-e",
          `
          const store = await import(${JSON.stringify(storeModule)});
          store.createDocument("write-failure.txt");
        `,
        ],
        {
          encoding: "utf-8",
          env: {
            ...process.env,
            DOCUMENT_STORE_PATH: storageDirectory,
          },
        },
      );

      expect(result.status).not.toBe(0);
      expect(result.stderr).toContain("EISDIR");
    } finally {
      rmSync(temporaryDirectory, { recursive: true, force: true });
    }
  });
});
