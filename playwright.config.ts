import { defineConfig, devices } from "@playwright/test";

const backendUrl = "http://127.0.0.1:3001";
const frontendUrl = "http://127.0.0.1:5173";

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  reporter: "list",

  use: {
    baseURL: frontendUrl,
    ...devices["Desktop Chrome"],
    headless: true,
  },

  webServer: [
    {
      command: "npx tsx server/src/e2eServer.ts",
      url: `${backendUrl}/api/health`,
      reuseExistingServer: !process.env.CI,
      timeout: 30_000,
    },
    {
      command: "npm --prefix client run dev -- --host 127.0.0.1",
      url: frontendUrl,
      reuseExistingServer: !process.env.CI,
      timeout: 30_000,
      env: {
        E2E_API_TARGET: backendUrl,
      },
    },
  ],
});
