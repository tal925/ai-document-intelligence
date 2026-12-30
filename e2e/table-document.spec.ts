import { test, expect } from "@playwright/test";

test("summarizes, searches, and answers from a CSV table", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Switch to English" }).click();

  await page.locator('input[type="file"]').setInputFiles({
    name: "e2e-employees.csv",
    mimeType: "text/csv",
    buffer: Buffer.from("name,department\nDana,Finance\nYael,Support", "utf-8"),
  });

  const indexed = page.getByText(/Document indexed successfully/);
  const replaceButton = page.getByRole("button", {
    name: "Replace existing document",
  });

  await expect(indexed.or(replaceButton)).toBeVisible();

  if (await replaceButton.isVisible()) {
    await replaceButton.click();
  }

  await expect(indexed).toBeVisible();

  await page.getByRole("button", { name: "Create summary" }).click();
  await expect(
    page.getByText(/Test summary: name: Dana \| department: Finance/),
  ).toBeVisible();

  await page.getByLabel("What are you looking for?").fill("Finance");
  await page.getByRole("button", { name: "Search" }).click();
  await expect(page.getByText("Passage 1 · Rows 2–3")).toBeVisible();

  await page.getByLabel("Your question").fill("Dana");
  await page.getByRole("button", { name: "Ask a question" }).click();
  await expect(page.getByText(/Test answer based on document/)).toBeVisible();
  await expect(page.getByText("Source 1 · Rows 2–3")).toBeVisible();
});
