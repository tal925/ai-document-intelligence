import { mkdtempSync, renameSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("node:fs", async (importOriginal) => {
  const actual = await importOriginal<typeof import("node:fs")>();

  return { ...actual, renameSync: vi.fn(actual.renameSync) };
});

const directory = mkdtempSync(join(tmpdir(), "document-store-retry-test-"));
vi.stubEnv("DOCUMENT_STORE_PATH", join(directory, "documents.json"));

const { createDocument, listDocuments } = await import("./documentStore.js");
const actualFs = await vi.importActual<typeof import("node:fs")>("node:fs");

function failWith(code: string) {
  return () => {
    throw Object.assign(new Error(code), { code });
  };
}

describe("saving documents when the storage file is locked", () => {
  beforeEach(() => {
    vi.mocked(renameSync).mockReset().mockImplementation(actualFs.renameSync);
  });

  afterAll(() => {
    vi.unstubAllEnvs();
    rmSync(directory, { recursive: true, force: true });
  });

  it.each(["EPERM", "EACCES", "EBUSY"])(
    "should save after a temporary %s error",
    (code) => {
      vi.mocked(renameSync)
        .mockImplementationOnce(failWith(code))
        .mockImplementationOnce(failWith(code));

      const id = createDocument("locked.txt");

      expect(renameSync).toHaveBeenCalledTimes(3);
      expect(listDocuments().some((document) => document.id === id)).toBe(true);
    },
  );

  it("should stop trying when the file stays locked", () => {
    const before = listDocuments();
    vi.mocked(renameSync).mockImplementation(failWith("EPERM"));

    expect(() => createDocument("locked.txt")).toThrow("EPERM");
    expect(renameSync).toHaveBeenCalledTimes(6);
    expect(listDocuments()).toEqual(before);
  });

  it("should not retry other errors", () => {
    vi.mocked(renameSync).mockImplementation(failWith("ENOSPC"));

    expect(() => createDocument("full.txt")).toThrow("ENOSPC");
    expect(renameSync).toHaveBeenCalledOnce();
  });
});
