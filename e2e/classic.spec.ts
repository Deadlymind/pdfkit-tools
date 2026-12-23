// The classic design keeps no files, so nothing has to move from there. What counts is that no file and no work is
// lost on the way from one design to the other. Runs with both designs behind the real web server.
import { type BrowserContext, expect, type Page, test } from "@playwright/test";
import { PDFDocument } from "pdf-lib";
import { fileName, pdfOf, put, saved, sheet } from "./bench";
import { button, type Design, listen, open, press, shows, stored } from "./both/steps";
import { plain } from "./papers";

const turnsOf = async (bytes: Uint8Array): Promise<number[]> => (await PDFDocument.load(bytes)).getPages().map((page) => page.getRotation().angle);
/** Presses the button of a page with open work: the other design comes in a tab of its own. */
async function pressBeside(context: BrowserContext, page: Page, here: Design): Promise<Page> {
  const opened = context.waitForEvent("page");
  await button(page, here).filter({ visible: true }).first().click();
  const beside = await opened;
  await shows(beside, here === "new" ? "classic" : "new");
  await shows(page, here);
  return beside;
}

test("a file and what was done to it outlive a look at the classic design", async ({ page }) => {
  const faults = listen(page);
  await open(page, "/rotate-pdf/", "new");
  await put(page, [pdfOf("harbour.pdf", await plain(3, "Quay"))]);
  await expect(fileName(page)).toHaveText("harbour.pdf");
  await sheet(page, 2).getByRole("button", { name: "Rotate page 2 clockwise", exact: true }).click();
  await expect(page.getByRole("button", { name: "Page 2, turned by 90°" })).toBeVisible();
  // Nobody waits before pressing the button.
  await press(page, "new");
  await expect(page).toHaveURL(/\/rotate-pdf\/$/);
  await expect(page.locator('input[type="file"]').first()).toBeAttached();
  // The classic design adds nothing. The mark is the one of the new design, so that it does not show its sample first.
  expect(await stored(page)).toEqual({ "local pdfkit.desk": "own" });
  await press(page, "classic");
  await expect(fileName(page)).toHaveText("harbour.pdf");
  await expect(page.getByRole("button", { name: "Page 2, turned by 90°" })).toBeVisible();
  const { name, bytes } = await saved(page);
  expect(name).toBe("harbour_rotated.pdf");
  expect(await turnsOf(bytes)).toEqual([0, 90, 0]);
  expect(faults).toEqual([]);
});

test("a file in the classic design stays open beside the new one", async ({ page, context }) => {
  const faults = listen(page);
  await open(page, "/rotate-pdf/", "classic");
  await page.locator('input[type="file"]').first().setInputFiles(pdfOf("letters.pdf", await plain(3, "Letter")));
  await expect(page.getByText("letters.pdf")).toBeVisible();
  await page.getByRole("button", { name: "Rotate page 3 clockwise" }).click();
  const beside = await pressBeside(context, page, "classic");
  // The same tool, with its own sample on the desk.
  await expect(beside).toHaveURL(/\/rotate-pdf\/$/);
  await expect(beside.locator(".cell")).not.toHaveCount(0);
  // Here everything is as it was, and it can be finished.
  await expect(page.getByText("letters.pdf")).toBeVisible();
  await page.getByRole("button", { name: "Apply rotation" }).click();
  const { bytes } = await saved(page, "Download");
  expect(await turnsOf(bytes)).toEqual([0, 0, 90]);
  expect(await stored(page)).toEqual({});
  // What one design has made, the other one can go on with.
  await put(beside, [pdfOf("letters_rotated.pdf", bytes)]);
  await expect(fileName(beside)).toHaveText("letters_rotated.pdf");
  await sheet(beside, 3).getByRole("button", { name: "Rotate page 3 counter-clockwise", exact: true }).click();
  expect(await turnsOf((await saved(beside)).bytes)).toEqual([0, 0, 0]);
  expect(faults).toEqual([]);
});

test("a tool of the new design goes on working while another tab goes back to the classic one", async ({ page, context }) => {
  const faults = listen(page);
  await open(page, "/delete-pages/", "new");
  await expect(page.locator(".cell")).not.toHaveCount(0);
  const elsewhere = await context.newPage();
  await open(elsewhere, "/merge-pdf/", "classic");
  // From here on the server answers with the classic design. What this page still has to load is only in the new one.
  await put(page, [pdfOf("ledger.pdf", await plain(4, "Ledger"))]);
  await expect(fileName(page)).toHaveText("ledger.pdf");
  await page.getByRole("button", { name: "Page 1", exact: true }).click();
  const { bytes } = await saved(page);
  expect((await PDFDocument.load(bytes)).getPageCount()).toBe(3);
  expect(faults).toEqual([]);
});
