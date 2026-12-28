import { test, expect } from "@playwright/test";

test("uploads and indexes a TXT document", async ({ page }) => {
  await page.goto("/");

  // Switch the interface to English for stable selectors.
  await page.getByRole("button", { name: "Switch to English" }).click();

  await expect(
    page.getByRole("heading", { name: "Saved documents" }),
  ).toBeVisible();

  await page.locator('input[type="file"]').setInputFiles({
    name: "e2e-smoke-test.txt",
    mimeType: "text/plain",
    buffer: Buffer.from(
      "DocuMind end-to-end testing document. The project uses retrieval augmented generation to answer questions.",
      "utf-8",
    ),
  });

  const replaceButton = page.getByRole("button", {
    name: "Replace existing document",
  });

  if (await replaceButton.isVisible().catch(() => false)) {
    await replaceButton.click();
  }

  await expect(page.getByText(/Document indexed successfully/)).toBeVisible();

  await expect(
    page.locator(".document-item").filter({
      hasText: "e2e-smoke-test.txt",
    }),
  ).toBeVisible();
});
