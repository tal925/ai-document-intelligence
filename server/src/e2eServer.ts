import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";

const storagePath = join(process.cwd(), "tmp", "e2e-documents.json");

mkdirSync(dirname(storagePath), { recursive: true });
process.env.DOCUMENT_STORE_PATH = storagePath;

const PORT = Number(process.env.E2E_PORT ?? 3001);

const [{ createApp }, { e2eAiServices }] = await Promise.all([
  import("./app.js"),
  import("./services/e2eAiServices.js"),
]);

const app = createApp(e2eAiServices, 1_000);

const server = app.listen(PORT, "127.0.0.1", () => {
  console.log(`E2E test server is running on port ${PORT}`);
});

function shutdown() {
  server.close(() => {
    process.exit(0);
  });
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
