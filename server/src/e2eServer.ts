import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";

// Configure isolated test storage before loading the app.
const storagePath = join(process.cwd(), "tmp", "e2e-documents.json");

mkdirSync(dirname(storagePath), { recursive: true });
process.env.DOCUMENT_STORE_PATH = storagePath;

const PORT = Number(process.env.E2E_PORT ?? 3001);

// Dynamic imports ensure documentStore reads the test storage path.
const [{ createApp }, { e2eAiServices }] = await Promise.all([
  import("./app.js"),
  import("./services/e2eAiServices.js"),
]);

const app = createApp(e2eAiServices);

const server = app.listen(PORT, () => {
  console.log(`E2E test server is running on port ${PORT}`);
});

function shutdown() {
  server.close(() => {
    process.exit(0);
  });
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
