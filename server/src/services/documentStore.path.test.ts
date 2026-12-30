import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, expect, it, vi } from "vitest";

vi.mock("node:fs", () => ({
  existsSync: vi.fn(() => true),
  mkdirSync: vi.fn(),
  readFileSync: vi.fn(() => "{}"),
  renameSync: vi.fn(),
  writeFileSync: vi.fn(),
}));

afterAll(() => {
  vi.unstubAllEnvs();
});

it("uses the default storage file when DOCUMENT_STORE_PATH is empty", async () => {
  vi.stubEnv("DOCUMENT_STORE_PATH", "");

  const { listDocuments } = await import("./documentStore.js");

  expect(listDocuments()).toEqual([]);
  expect(vi.mocked(readFileSync).mock.lastCall?.[0]).toMatch(
    new RegExp(`${join("data", "documents.json").replace("\\", "\\\\")}$`),
  );
});
