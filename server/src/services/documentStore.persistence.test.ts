import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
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
            const id = store.saveDocument([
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
            const id = store.saveDocument([
              {
                index: 0,
                content: "Document to delete",
                embedding: [0.1, 0.2, 0.3]
              }
            ]);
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
          store.saveDocument([
            {
              index: 0,
              content: "Write failure test",
              embedding: [0.1, 0.2, 0.3]
            }
          ]);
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
