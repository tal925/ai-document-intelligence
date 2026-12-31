import { test, expect, type Page } from "@playwright/test";

async function openApp(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: "Switch to English" }).click();
}

async function uploadFile(page: Page, name: string, content: string) {
  await page.locator('input[type="file"]').setInputFiles({
    name,
    mimeType: "application/octet-stream",
    buffer: Buffer.from(content, "utf-8"),
  });
}

async function uploadDocument(page: Page, prefix: string, content: string) {
  const name = `${prefix}-${Date.now()}.md`;

  await uploadFile(page, name, content);
  await expect(page.getByText(/Document indexed successfully/)).toBeVisible();

  return name;
}

async function ask(page: Page, question: string) {
  await page.getByLabel("Your question").fill(question);
  await page.getByRole("button", { name: "Ask a question" }).click();
}

async function deleteDocument(page: Page, name: string) {
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: `Delete ${name}` }).click();
  await expect(page.getByText("The document was deleted.")).toBeVisible();
}

test("keeps answers and sources in the question history", async ({ page }) => {
  const answer = page.getByText(/Test answer based on document/);
  const source = page.getByText("Source 1 · Heading: Vacation");
  const noSources = page.getByText(/No relevant source passages were found/);

  await openApp(page);
  const name = await uploadDocument(
    page,
    "history",
    "# Vacation\nEmployees get twenty days.",
  );

  await ask(page, "twenty days");
  await expect(answer).toBeVisible();
  await expect(source).toBeVisible();

  await ask(page, "parking");
  await expect(noSources).toBeVisible();
  await expect(source).toBeHidden();

  await openApp(page);
  await page.locator(".document-item").filter({ hasText: name }).click();
  await page.getByRole("button", { name: /Question history/ }).click();

  const items = page.locator(".history-item");
  await expect(items).toHaveCount(2);
  await expect(items.first()).toContainText("parking");

  await items.filter({ hasText: "twenty days" }).click();
  await expect(answer).toBeVisible();
  await expect(source).toBeVisible();

  await items.filter({ hasText: "parking" }).click();
  await expect(noSources).toBeVisible();

  await deleteDocument(page, name);
});

test("answers a summary request from the whole document", async ({ page }) => {
  const summary = page.getByText(/Test summary: # Vacation/);
  const basis = page.getByText("This summary is based on the whole document.");

  await openApp(page);
  const name = await uploadDocument(
    page,
    "summary",
    "# Vacation\nEmployees get twenty days.",
  );

  await ask(page, "תסכם לי את המסמך");
  await expect(summary).toBeVisible();
  await expect(basis).toBeVisible();

  await ask(page, "twenty days");
  await expect(basis).toBeHidden();

  await page.getByRole("button", { name: /Question history/ }).click();
  await page.locator(".history-item").filter({ hasText: "תסכם" }).click();
  await expect(summary).toBeVisible();
  await expect(basis).toBeVisible();

  await deleteDocument(page, name);
});

test("removes a deleted document permanently", async ({ page }) => {
  await openApp(page);
  const name = await uploadDocument(page, "delete", "Temporary document");
  const item = page.locator(".document-item").filter({ hasText: name });

  await expect(item).toBeVisible();
  await deleteDocument(page, name);
  await expect(item).toHaveCount(0);

  const documentsLoaded = page.waitForResponse(
    (response) => new URL(response.url()).pathname === "/api/documents",
  );
  await openApp(page);
  await documentsLoaded;
  await expect(page.getByText("Loading saved documents...")).toBeHidden();
  await expect(item).toHaveCount(0);
});

test("explains upload errors and accepts a valid file afterwards", async ({
  page,
}) => {
  await openApp(page);

  await uploadFile(page, "slides.pptx", "slides");
  await expect(page.getByRole("alert")).toContainText("Please select a PDF");

  await uploadFile(page, "damaged.xlsx", "not a workbook");
  await expect(page.getByRole("alert")).toContainText(
    "The file could not be read",
  );

  const name = await uploadDocument(page, "valid", "A valid document");
  await expect(page.getByRole("alert")).toHaveCount(0);

  await deleteDocument(page, name);
});
