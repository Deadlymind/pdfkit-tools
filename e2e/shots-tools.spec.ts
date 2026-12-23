// Pictures of what the pictures of the pages do not show: every other tool, and the bench in the middle of work.
import { expect, type Page, test } from "@playwright/test";
import { drag, fileName, jpgOf, open, pdfOf, put, saved, sheet } from "./bench";
import { form, locked, photo, plain, turned } from "./papers";
import { shoot, sizes } from "./site";

const others = ["merge-pdf", "split-pdf", "organize-pdf", "rotate-pdf", "text-watermark", "image-watermark", "jpg-to-pdf", "pdf-to-image", "pdf-to-text"];
const phone = { viewport: sizes.phone, hasTouch: true, isMobile: true };

for (const slug of others) {
  test(`pictures of ${slug} on a desk`, async ({ page }) => {
    await page.setViewportSize(sizes.desktop);
    await open(page, `/${slug}/`);
    await shoot(page, `tool-${slug}.desktop.light`);
    await page.emulateMedia({ colorScheme: "dark" });
    await page.waitForTimeout(400);
    await shoot(page, `tool-${slug}.desktop.dark`);
  });
  test.describe("small", () => {
    test.use(phone);
    test(`pictures of ${slug} on a phone`, async ({ page }) => {
      await open(page, `/${slug}/`);
      await shoot(page, `tool-${slug}.phone.light`);
      await page.getByRole("button", { name: "Settings" }).tap();
      await page.waitForTimeout(350);
      await shoot(page, `tool-${slug}.phone.open`);
    });
  });
}

test("pictures of what the desk shows for each tool", async ({ page }) => {
  await page.setViewportSize(sizes.desktop);
  await open(page, "/");
  for (const slug of ["split-pdf", "booklet-pdf", "crop-pdf", "pdf-to-text", "merge-pdf", "text-watermark"]) {
    await page.locator(`.fitting [data-tool="${slug}"] a`).hover();
    await page.waitForTimeout(700);
    await shoot(page, `act-${slug}`);
  }
});

test("pictures of a file of one's own on the desk", async ({ page }) => {
  await page.setViewportSize(sizes.desktop);
  await open(page, "/");
  await put(page, [pdfOf("Minutes of the harbour council, third meeting in February.pdf", await turned())]);
  await expect(page.locator('.fitting [data-tool="rotate-pdf"] small')).toContainText("upright");
  await page.waitForTimeout(900);
  await shoot(page, "own-home");
  await put(page, [pdfOf("diary.pdf", locked("lintel"))]);
  await expect(page.getByLabel("Password")).toBeVisible();
  await shoot(page, "own-home-locked");
});

async function many(page: Page, slug: string): Promise<void> {
  await open(page, `/${slug}/`);
  await put(page, [pdfOf("folds.pdf", await plain(23, "Fold"))]);
  await expect(fileName(page)).toHaveText("folds.pdf");
  await page.waitForTimeout(700);
}
test("pictures of the bench in the middle of work", async ({ page }) => {
  await page.setViewportSize(sizes.desktop);
  await many(page, "organize-pdf");
  await page.getByRole("button", { name: "Page 2", exact: true }).click();
  await page.getByRole("button", { name: "Page 3", exact: true }).click();
  await drag(page, sheet(page, 2), sheet(page, 6), "after", false);
  await page.waitForTimeout(300);
  await shoot(page, "work-drag");
  await page.mouse.up();
  await saved(page);
  await page.waitForTimeout(500);
  await shoot(page, "work-saved");
  await page.getByRole("button", { name: "Use this PDF in…" }).click();
  await page.waitForTimeout(300);
  await shoot(page, "work-next");
  await page.keyboard.press("Escape");
  await page.locator(".tray-button").click();
  await page.waitForTimeout(300);
  await shoot(page, "work-tray");
  await page.keyboard.press("Escape");
  await page.locator(".rail").getByRole("link", { name: "Rotate PDF" }).click();
  await expect(page.locator(".left-over")).toBeVisible();
  await page.waitForTimeout(500);
  await shoot(page, "work-left-over");
});

test("pictures of files that cannot be changed", async ({ page }) => {
  await page.setViewportSize(sizes.desktop);
  await open(page, "/rotate-pdf/");
  await put(page, [pdfOf("contract.pdf", locked())]);
  await expect(page.locator(".refusal")).toBeVisible();
  await shoot(page, "work-refused");
  await put(page, [pdfOf("diary.pdf", locked("lintel"))]);
  await expect(page.locator(".refusal")).toContainText("If you know the password");
  await page.locator(".refusal").getByRole("link", { name: "PDF to Image" }).click();
  await expect(page.getByLabel("Password")).toBeVisible();
  await page.getByLabel("Password").fill("no");
  await page.keyboard.press("Enter");
  await expect(page.locator("#password-wrong")).toContainText("password");
  await shoot(page, "work-password");
});

test("pictures of merging files of one's own", async ({ page }) => {
  await page.setViewportSize(sizes.desktop);
  await open(page, "/merge-pdf/");
  await put(page, [pdfOf("A very long name for a very short file that nobody wanted to read in the first place.pdf", await plain(1)), pdfOf("form.pdf", await form()), pdfOf("turned.pdf", await turned())]);
  await expect(page.locator(".bundle")).toHaveCount(3);
  await page.locator(".bundle").nth(1).getByLabel("Pages").fill("2-9");
  await page.waitForTimeout(900);
  await shoot(page, "work-merge");
});

test("pictures of other pages", async ({ page }) => {
  await page.setViewportSize(sizes.desktop);
  await open(page, "/image-watermark/");
  await put(page, [jpgOf("held sideways.jpg", photo(6))]);
  await page.waitForTimeout(900);
  await shoot(page, "work-stamp");
  await open(page, "/privacy/");
  await shoot(page, "page-privacy", true);
  await open(page, "/nowhere/");
  await shoot(page, "page-lost");
  await open(page, "/merge-pdf/");
  await shoot(page, "page-merge-whole", true);
});

test.describe("in German on a small phone", () => {
  test.use({ viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true, locale: "de-DE" });
  test("pictures of the bench in German", async ({ page }) => {
    for (const slug of ["merge-pdf", "crop-pdf", "text-watermark"]) {
      await open(page, `/${slug}/`);
      await shoot(page, `german-${slug}`);
      await page.locator(".drawer-button").tap();
      await page.waitForTimeout(350);
      await shoot(page, `german-${slug}-open`);
    }
  });
});
