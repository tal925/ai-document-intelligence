import { tmpdir } from "node:os";
import { join } from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // Keep test documents out of the real data file.
    env: {
      DOCUMENT_STORE_PATH: join(tmpdir(), `documind-test-${process.pid}.json`),
    },
  },
});
