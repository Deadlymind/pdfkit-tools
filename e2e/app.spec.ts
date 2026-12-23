// The app as visitors use it. Every tool that gives back a file is judged by that file, opened again by another program.
import { writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { expect, type Page, test } from "@playwright/test";
import { degrees, PDFName, PDFRawStream } from "pdf-lib";
import { drag, dots, fileName, hue, jpgOf, open, pdfOf, put, saved, sheet, sizeInWords, sizeSaid, unzip } from "./bench";
import { a5, damaged, form, insides, layers, locked, PDFDocument, photo, placesIn, plain, turned, wide, wordsIn } from "./papers";
import { png } from "./samples";
import { settle, watch } from "./site";

let problems: string[] = [];
test.use({ viewport: { width: 1440, height: 900 } });
test.beforeEach(({ page }) => {
  problems = watch(page);
});
test.afterEach(() => {
  expect(problems).toEqual([]);
});

const tool = (page: Page, slug: string) => page.locator(`.fitting [data-tool="${slug}"] a`);
const undo = (page: Page) => page.locator(".bench-bar").getByRole("button", { name: "Undo", exact: true });
const redo = (page: Page) => page.locator(".bench-bar").getByRole("button", { name: "Redo", exact: true });
const pages = (bytes: Uint8Array) => PDFDocument.load(bytes, { updateMetadata: false }).then((doc) => doc.getPages());
const picturesIn = async (bytes: Uint8Array) =>
  (await PDFDocument.load(bytes)).context.enumerateIndirectObjects().flatMap(([, one]) => (one instanceof PDFRawStream && one.dict.get(PDFName.of("Subtype")) === PDFName.of("Image") ? [one] : []));

/** Everything that this browser has stored for the site. */
const keptOnDevice = (page: Page) =>
  page.evaluate(async () => {
    const all: string[] = [JSON.stringify(localStorage), JSON.stringify(sessionStorage), document.cookie];
    for (const { name } of await indexedDB.databases()) {
      const base = await new Promise<IDBDatabase>((done) => {
        const ask = indexedDB.open(name ?? "");
        ask.onsuccess = () => done(ask.result);
      });
      for (const store of base.objectStoreNames)
        all.push(
          await new Promise<string>((done) => {
            const ask = base.transaction(store).objectStore(store).getAll();
            ask.onsuccess = () => done(JSON.stringify(ask.result));
          }),
        );
      base.close();
    }
    return all.join("\n");
  });

/** How many files lie in the storage of this browser. */
const filesOnDevice = (page: Page) =>
  page.evaluate(async () => {
    const base = await new Promise<IDBDatabase>((done) => {
      const ask = indexedDB.open("loadout");
      ask.onsuccess = () => done(ask.result);
    });
    const keys = await new Promise<IDBValidKey[]>((done) => {
      const ask = base.transaction("drafts").objectStore("drafts").getAllKeys();
      ask.onsuccess = () => done(ask.result);
    });
    base.close();
    return keys.filter((key) => String(key).startsWith("desk.file.")).length;
  });

test.describe("the desk", () => {
  test("shows what a tool would do, and the tool goes on from there", async ({ page }) => {
    await open(page, "/");
    await expect(tool(page, "rotate-pdf").locator("small")).toHaveText("Page 5 lies on its side");
    // The page stands up as soon as the tool is pointed at, and lies down again for the next one.
    const fifth = page.locator('.mat [data-key="4"]');
    const angle = () => fifth.evaluate((one) => /rotate\((-?[\d.]+)deg\)/.exec((one as HTMLElement).style.transform)?.[1]);
    expect(Math.abs(Number(await angle()))).toBe(90);
    await tool(page, "split-pdf").hover();
    await expect.poll(async () => Math.abs(Number(await angle()))).toBeLessThan(5);
    await expect(page.locator(".pencil").first()).toBeVisible();
    await tool(page, "rotate-pdf").click();
    await expect(page).toHaveURL(/\/rotate-pdf\/$/);
    await expect(page.getByRole("button", { name: /^Page 5, turned by \d+°$/ })).toBeVisible();
    const { name, bytes } = await saved(page);
    expect(name).toBe("how-to-refold-a-map_rotated.pdf");
    const words = await wordsIn(bytes);
    expect(words).toHaveLength(8);
    // Every page of the sample can be read without turning the head now.
    for (let number = 1; number <= 8; number += 1) {
      const places = await placesIn(bytes, number);
      expect(places.filter(({ angle: turn }) => Math.round(turn) % 360 !== 0), `page ${number}`).toEqual([]);
    }
  });

  test("lets the pages be sorted right there", async ({ page }) => {
    await open(page, "/");
    await drag(page, page.locator('.mat [data-key="0"]'), page.locator('.mat [data-key="2"]'), "after");
    await expect(tool(page, "organize-pdf").locator("small")).toHaveText("Sorted on the desk, ready to be saved");
    await tool(page, "organize-pdf").click();
    await expect(page.locator(".cell").nth(2).locator("em")).toHaveText("was 1");
    const { bytes } = await saved(page);
    expect((await wordsIn(bytes)).map((words) => words.slice(0, 11))).toEqual(["Why it neve", "Six folds, ", "How to refo", "Tries it ta", "Who folded ", "Emergency f", "Questions C", "Declaration"]);
  });

  test("takes a file of one's own and says what fits it", async ({ page }) => {
    await open(page, "/");
    await put(page, [pdfOf("Letters of a harbour.pdf", await turned())]);
    await expect(page.locator(".mat-name .tray-name")).toHaveText("Letters of a harbour.pdf");
    await expect(page.locator(".mat li.lying")).toHaveCount(5);
    // Pages 2, 3 and 4 were drawn upright and then turned.
    await expect(tool(page, "rotate-pdf").locator("small")).toHaveText("3 pages do not stand upright");
    await tool(page, "rotate-pdf").click();
    const { bytes } = await saved(page);
    for (const number of [1, 2, 3, 4]) expect((await placesIn(bytes, number)).map(({ angle }) => Math.round(angle) % 360), `page ${number}`).toEqual([0]);
  });

  test("sends pictures to the tool for pictures", async ({ page }) => {
    await open(page, "/");
    await put(page, [jpgOf("quay.jpg", photo(1)), png()]);
    await expect(page).toHaveURL(/\/jpg-to-pdf\/$/);
    await expect(page.locator(".cell")).toHaveCount(2);
    await expect(page.locator(".cell").first()).toContainText("quay.jpg");
  });

  test("puts files together that were opened at once, and names what it left out", async ({ page }) => {
    await open(page, "/");
    await put(page, [pdfOf("second.pdf", await plain(2)), pdfOf("first.pdf", await plain(3)), jpgOf("quay.jpg", photo(1))]);
    await expect(page.locator(".k-toast").filter({ hasText: "1 picture was left out" })).toBeVisible();
    const merge = page.locator(".fitting li").first();
    await expect(merge).toContainText("Merge PDF");
    await expect(merge).toContainText("Puts your 2 files together");
    // The other file waits in the list beside the name.
    await expect(page.locator(".mat li.lying")).toHaveCount(2);
    await page.locator(".mat-name .tray-button").click();
    await page.locator(".popup .tray-file").filter({ hasText: "first.pdf" }).click();
    await expect(page.locator(".mat li.lying")).toHaveCount(3);
    await merge.getByRole("link").click();
    await expect(page.locator(".bundle h2")).toHaveText(["second.pdf", "first.pdf"]);
    expect(await pages((await saved(page)).bytes)).toHaveLength(5);

    // Two more. Nobody has done anything to the list before, so it makes room for them.
    await page.locator(".brand").click();
    await put(page, [pdfOf("third.pdf", await plain(4)), pdfOf("fourth.pdf", await plain(1))]);
    await expect(page.locator(".mat li.lying")).toHaveCount(4);
    await merge.getByRole("link").click();
    await expect(page.locator(".bundle h2")).toHaveText(["third.pdf", "fourth.pdf"]);
    // And two more, after somebody has worked on the list: files are not mixed without a question.
    await page.locator(".bundle").first().getByLabel("Pages").fill("2");
    await page.locator(".brand").click();
    await put(page, [pdfOf("fifth.pdf", await plain(5)), pdfOf("sixth.pdf", await plain(1)), pdfOf("contract.pdf", locked())]);
    await expect(page.locator(".mat li.lying")).toHaveCount(5);
    await merge.getByRole("link").click();
    await expect(page.locator(".left-over").first()).toContainText("2 files lie on the desk, but not in this list.");
    await expect(page.locator(".left-over").nth(1)).toContainText("“contract.pdf” is locked with a password and cannot be merged.");
    await expect(page.locator(".bundle h2")).toHaveText(["third.pdf", "fourth.pdf"]);
    await page.getByRole("button", { name: "Start a new list" }).click();
    await expect(page.locator(".bundle h2")).toHaveText(["fifth.pdf", "sixth.pdf"]);
    await undo(page).click();
    await page.getByRole("button", { name: "Add them" }).click();
    await expect(page.locator(".bundle h2")).toHaveText(["third.pdf", "fourth.pdf", "fifth.pdf", "sixth.pdf"]);
    // What somebody takes out is not offered again.
    await page.getByRole("button", { name: "Remove sixth.pdf" }).click();
    await expect(page.locator(".bundle")).toHaveCount(3);
    await expect(page.locator(".left-over")).toHaveCount(1);
  });

  test("tells what a PDF is good for in the tool for pictures", async ({ page }) => {
    await open(page, "/jpg-to-pdf/");
    await put(page, [pdfOf("ready.pdf", await plain(2))]);
    await expect(page.locator(".k-toast").filter({ hasText: "“ready.pdf” is on the desk" })).toContainText("It is a PDF already.");
    await put(page, [pdfOf("ready.pdf", await plain(2)), jpgOf("quay.jpg", photo(1))]);
    await expect(page.locator(".k-toast").filter({ hasText: "1 PDF was left out" })).toBeVisible();
    await expect(page.locator(".cell")).toHaveCount(1);
  });

  test("finds a tool under the names people have for it", async ({ page }) => {
    await open(page, "/");
    const search = page.getByRole("searchbox", { name: "Search the tools" });
    await search.fill("margins");
    await expect(page.locator(".index a").filter({ hasText: "Crop Pages" })).toBeVisible();
    await search.fill("zebra");
    await expect(page.locator(".nothing")).toContainText("No tool fits “zebra”");
    await search.press("Escape");
    await expect(page.locator(".index a")).toHaveCount(15);
  });

  test("finds it in a Turkish browser, too, where a capital i has a dot", async ({ browser, baseURL }) => {
    const context = await browser.newContext({ baseURL, locale: "tr-TR", serviceWorkers: "block" });
    const page = await context.newPage();
    await open(page, "/");
    await page.locator(".search input").fill("IMAGE");
    await expect(page.locator(".index a")).toHaveCount(3);
    await context.close();
  });

  test("works out the sheets of a booklet with the function that makes them", async ({ page }) => {
    await open(page, "/");
    const folding = page.locator(".folding");
    await folding.getByRole("spinbutton", { name: "Pages in your PDF" }).fill("9");
    await expect(folding.locator(".folding-sum")).toContainText("3 sheets of paper");
    await expect(folding.locator(".folding-sum")).toContainText("3 pages at the end stay empty");
    // Folded by hand: 12 places, of which 10, 11 and 12 stay white.
    await expect(folding.locator(".folded b")).toHaveText(["", "1", "2", "", "", "3", "4", "9", "8", "5", "6", "7"]);
  });
});

test.describe("each tool gives back the right file", () => {
  test("merging keeps the order, the turns, the forms and the bookmarks", async ({ page }) => {
    await open(page, "/merge-pdf/");
    await put(page, [pdfOf("b form.pdf", await form("Olive Marrow")), pdfOf("a turned.pdf", await turned()), pdfOf("c form.pdf", await form("Basil Thorn"))]);
    // The samples go, the own files stay.
    await expect(page.locator(".bundle h2")).toHaveText(["b form.pdf", "a turned.pdf", "c form.pdf"]);
    await page.getByRole("button", { name: "Sort by name" }).click();
    await expect(page.locator(".bundle h2")).toHaveText(["a turned.pdf", "b form.pdf", "c form.pdf"]);
    await page.locator(".bundle").nth(1).getByLabel("Pages").pressSequentially("3, 1");
    await page.getByRole("textbox", { name: "File name" }).fill("everything");
    // Until the new file is there, a share of the work stands here.
    await expect(sizeSaid(page)).toHaveText(/B$/);
    const said = await sizeSaid(page).innerText();
    const { name, bytes } = await saved(page);
    expect(name).toBe("everything.pdf");
    expect(sizeInWords(bytes)).toBe(said);
    const words = await wordsIn(bytes);
    expect(words.map((one) => one.replace(/ (Olive|Basil|Port|SECRET).*$/, ""))).toEqual(["Turned 0", "Turned 90", "Turned 180", "Turned 270", "Inside the frame", "Form page 3", "Form page 1", "Form page 1", "Form page 2", "Form page 3"]);
    expect((await pages(bytes)).map((one) => one.getRotation().angle)).toEqual([0, 90, 180, 270, 0, 0, 0, 0, 0, 0]);
    const doc = await PDFDocument.load(bytes);
    const texts = doc.getForm().getFields().filter((field) => /name/.test(field.getName())).map((field) => doc.getForm().getTextField(field.getName()).getText());
    expect(texts.sort()).toEqual(["Basil Thorn", "Olive Marrow"]);
    // Another program finds the bookmark of each file, and below it the ones the file brought along.
    const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
    const task = getDocument({ data: new Uint8Array(bytes), verbosity: 0 });
    const outline = await (await task.promise).getOutline();
    expect(outline.map(({ title, items }) => [title, items.map((item) => item.title)])).toEqual([["a turned", []], ["b form", ["Chapter 1", "Chapter 3"]], ["c form", ["Chapter 1", "Chapter 2", "Chapter 3"]]]);
    await task.destroy();
  });

  test("merging takes more files than the desk keeps, and still has them after a reload", async ({ page }) => {
    await open(page, "/merge-pdf/");
    const names = Array.from({ length: 16 }, (_, index) => `minutes ${index + 1}`);
    await put(page, await Promise.all(names.map(async (name) => pdfOf(`${name}.pdf`, await plain(1, name)))));
    await expect(page.locator(".bundle")).toHaveCount(16);
    const all = names.map((name) => `${name} 1`);
    expect(await wordsIn((await saved(page)).bytes)).toEqual(all);
    // What is typed is written down after a moment.
    await page.locator(".bundle").nth(15).getByLabel("Pages").fill("1, 1");
    await expect(page.locator(".bundle").nth(15)).toContainText("2 pages, in this order");
    await page.waitForTimeout(1500);
    await page.reload();
    await settle(page);
    await expect(page.locator(".bundle")).toHaveCount(16);
    expect(await wordsIn((await saved(page)).bytes)).toEqual([...all, "minutes 16 1"]);
  });

  test("splitting cuts where the scissors were, and every file is whole", async ({ page }) => {
    await open(page, "/split-pdf/");
    await put(page, [pdfOf("folds.pdf", await plain(5))]);
    await expect(page.getByLabel("Page ranges")).toHaveValue("1-3, 4-5");
    await page.getByRole("button", { name: "Cut between page 1 and page 2" }).click();
    await page.getByRole("button", { name: "Join page 3 and page 4 again" }).click();
    await expect(page.getByLabel("Page ranges")).toHaveValue("1, 2-5");
    const { name, bytes } = await saved(page, "Download ZIP");
    expect(name).toBe("folds_split.zip");
    const files = unzip(bytes);
    expect(files.map((file) => file.name)).toEqual(["folds_1_page-1.pdf", "folds_2_pages-2-5.pdf"]);
    expect(await Promise.all(files.map((file) => wordsIn(file.bytes)))).toEqual([["Sheet 1"], ["Sheet 2", "Sheet 3", "Sheet 4", "Sheet 5"]]);
    const one = await saved(page, page.getByRole("button", { name: "Download folds_2_pages-2-5.pdf" }));
    expect(one.name).toBe("folds_2_pages-2-5.pdf");
    expect(await wordsIn(one.bytes)).toHaveLength(4);
  });

  test("extracting takes the pages somebody clicked, and types them out", async ({ page }) => {
    await open(page, "/extract-pages/");
    await put(page, [pdfOf("folds.pdf", await plain(6))]);
    await expect(fileName(page)).toHaveText("folds.pdf");
    await expect(page.getByRole("button", { name: "Download PDF", exact: true })).toBeDisabled();
    await expect(page.locator(".slip-why")).toHaveText("Select at least one page.");
    await page.getByRole("button", { name: "Page 2", exact: true }).click();
    await page.getByRole("button", { name: "Page 4", exact: true }).click({ modifiers: ["Shift"] });
    await expect(page.getByLabel("Page numbers")).toHaveValue("2-4");
    await page.getByLabel("Page numbers").fill("");
    await page.getByLabel("Page numbers").pressSequentially("6, 1");
    const { name, bytes } = await saved(page);
    expect(name).toBe("folds_extracted.pdf");
    // As a list of pages to keep it has no order of its own: that is what Reorder Pages is for.
    expect(await wordsIn(bytes)).toEqual(["Sheet 1", "Sheet 6"]);
    await page.getByRole("radio", { name: "One PDF per page" }).check();
    const zip = unzip((await saved(page, "Download ZIP")).bytes);
    expect(zip.map((file) => file.name)).toEqual(["folds_page-1.pdf", "folds_page-6.pdf"]);
    expect(await wordsIn(zip[1].bytes)).toEqual(["Sheet 6"]);
  });

  test("deleting leaves nothing of the page behind", async ({ page }) => {
    await open(page, "/delete-pages/");
    await put(page, [pdfOf("form.pdf", await form())]);
    await page.getByRole("button", { name: "Page 2", exact: true }).click();
    const { bytes } = await saved(page);
    expect(await wordsIn(bytes)).toHaveLength(2);
    const all = await insides(bytes);
    expect(all).not.toContain("Form page 2");
    expect(all).not.toContain("SECRET");
    expect(all).toContain("Form page 3");
    await page.getByRole("button", { name: "All", exact: true }).click();
    await expect(page.locator(".slip-why")).toHaveText("You can't delete every page — at least one page must remain.");
  });

  test("sorting with the mouse and with the keyboard ends in the same order as the file", async ({ page }) => {
    await open(page, "/organize-pdf/");
    await put(page, [pdfOf("folds.pdf", await plain(5))]);
    await expect(fileName(page)).toHaveText("folds.pdf");
    await drag(page, sheet(page, 5), sheet(page, 2), "before", false);
    await expect(page.locator(".ghost-label")).toHaveText("Page 5 goes after page 1");
    await page.mouse.up();
    await expect(page.locator(".cell strong").first()).toBeVisible();
    // Position 4 holds page 3. It goes to the front, without a mouse.
    await page.getByRole("button", { name: "Position 4: page 3" }).focus();
    await page.keyboard.press("Space");
    await page.keyboard.press("Home");
    await page.keyboard.press("Space");
    await expect(page.getByRole("button", { name: "Position 1: page 3" })).toBeFocused();
    expect(await wordsIn((await saved(page)).bytes)).toEqual(["Sheet 3", "Sheet 1", "Sheet 5", "Sheet 2", "Sheet 4"]);
    await page.keyboard.press("Control+z");
    await expect(page.getByRole("button", { name: "Position 4: page 3" })).toBeVisible();
    await undo(page).click();
    await expect(page.locator(".cell em")).toHaveCount(0);
    await redo(page).click();
    await expect(page.getByRole("button", { name: "Position 2: page 5" })).toBeVisible();
    await page.keyboard.press("Escape");
    // Several at once, with something between them.
    await page.getByRole("button", { name: "Page 1", exact: true }).click();
    await page.getByRole("button", { name: "Position 3: page 2" }).click();
    await drag(page, sheet(page, 1), sheet(page, 5), "after");
    expect(await wordsIn((await saved(page)).bytes)).toEqual(["Sheet 5", "Sheet 3", "Sheet 4", "Sheet 1", "Sheet 2"]);
  });

  test("turning adds to the turn a page has", async ({ page }) => {
    await open(page, "/rotate-pdf/");
    await put(page, [pdfOf("turned.pdf", await turned())]);
    await expect(fileName(page)).toHaveText("turned.pdf");
    await page.getByRole("button", { name: "Rotate page 1 clockwise" }).click();
    await page.getByRole("button", { name: "Rotate page 4 clockwise" }).click();
    await page.getByRole("button", { name: "Rotate page 2 counter-clockwise" }).click();
    expect((await pages((await saved(page)).bytes)).map((one) => one.getRotation().angle)).toEqual([90, 0, 180, 0, 0]);
    // Reads the text to find the pages that do not stand upright.
    await page.getByRole("button", { name: "Reset all pages" }).click();
    await page.getByRole("button", { name: "Turn sideways pages upright" }).click();
    await expect(page.getByText("3 pages now stand upright")).toBeVisible();
    expect((await pages((await saved(page)).bytes)).map((one) => one.getRotation().angle)).toEqual([0, 0, 0, 0, 0]);
  });

  test("numbers stand where the preview shows them, also on turned pages", async ({ page }) => {
    await open(page, "/add-page-numbers/");
    await put(page, [pdfOf("turned.pdf", await turned())]);
    await expect(fileName(page)).toHaveText("turned.pdf");
    await page.getByRole("radio", { name: "Page 1 of 5" }).check();
    await page.getByRole("spinbutton", { name: "Start at" }).fill("7");
    await page.locator(".places").getByRole("radio").nth(2).check();
    const shown = await page.locator(".cell").nth(1).locator("svg.marks text").evaluate((text) => {
      const box = (text as SVGGraphicsElement).getBBox();
      return { x: box.x, text: text.textContent };
    });
    const { bytes } = await saved(page);
    for (const number of [1, 2, 3, 4, 5]) {
      const [mark] = (await placesIn(bytes, number)).filter(({ text }) => text.startsWith("Page "));
      expect(mark.text).toBe(`Page ${number + 6} of 11`);
      expect(Math.round(mark.angle) % 360).toBe(0);
      // Upper right corner, 28 points from the edge.
      expect(mark.page.width - mark.x - mark.width).toBeCloseTo(28, 0);
      if (number === 2) expect(Math.abs(mark.x - shown.x)).toBeLessThan(1);
    }
    expect(shown.text).toBe("Page 8 of 11");
  });

  test("a stamp of words may be written in any script", async ({ page }) => {
    await open(page, "/text-watermark/");
    await put(page, [pdfOf("folds.pdf", await plain(3))]);
    await expect(fileName(page)).toHaveText("folds.pdf");
    const field = page.getByLabel("Words of the stamp");
    await field.fill("");
    await expect(page.locator(".slip-why")).toHaveText("Enter the watermark text.");
    await field.pressSequentially("NOT YET");
    const first = await saved(page);
    expect(first.name).toBe("folds_watermarked.pdf");
    expect(await wordsIn(first.bytes)).toEqual([1, 2, 3].map((number) => expect.stringContaining(`Sheet ${number}`)));
    const [stamp] = (await placesIn(first.bytes, 2)).filter(({ text }) => text === "NOT YET");
    // Its middle is the middle of the page, whatever its turn.
    const turn = (stamp.angle * Math.PI) / 180;
    expect(stamp.x + (stamp.width / 2) * Math.cos(turn)).toBeGreaterThan(150);
    // Letters that no built-in typeface has are painted by the browser and placed as a picture.
    await field.fill("مسودة ✓");
    const second = await saved(page);
    const drawn = (await PDFDocument.load(second.bytes)).context.enumerateIndirectObjects().filter(([, one]) => one instanceof PDFRawStream && one.dict.get(PDFName.of("Subtype")) === PDFName.of("Image"));
    expect(drawn.length).toBeGreaterThan(0);
    expect(await wordsIn(second.bytes)).toEqual(["Sheet 1", "Sheet 2", "Sheet 3"]);
  });

  test("a picture is stamped the way the camera held it, where it was dragged to", async ({ page }) => {
    await open(page, "/image-watermark/");
    await put(page, [pdfOf("blank.pdf", await blank(2)), jpgOf("held sideways.jpg", photo(6))]);
    await expect(fileName(page)).toHaveText("blank.pdf");
    await expect(page.locator(".stamp-picture")).toContainText("held sideways.jpg");
    await page.getByRole("slider", { name: "Opacity" }).fill("100");
    await page.getByRole("slider", { name: "Rotation" }).fill("0");
    // Centre of the page to the upper left part of it.
    const grip = page.getByRole("button", { name: "Move the stamp on page 1" });
    const [box, sheetBox] = [await grip.boundingBox(), await page.locator(".cell .sheet").first().boundingBox()];
    if (!box || !sheetBox) throw new Error("No stamp");
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(sheetBox.x + sheetBox.width * 0.4, sheetBox.y + sheetBox.height * 0.3, { steps: 8 });
    await page.mouse.up();
    const after = await grip.boundingBox();
    if (!after) throw new Error("No stamp");
    const { bytes } = await saved(page);
    // Another tool of the app paints the page, and Chrome tells the colours.
    await open(page, "/pdf-to-image/");
    await put(page, [pdfOf("stamped.pdf", bytes)]);
    await expect(fileName(page)).toHaveText("stamped.pdf");
    const picture = await saved(page, page.getByRole("button", { name: "Download stamped_page-1.png" }));
    const at = (x: number, y: number): [number, number] => [(after.x - sheetBox.x + after.width * x) / sheetBox.width, (after.y - sheetBox.y + after.height * y) / sheetBox.height];
    const { colours } = await dots(page, picture.bytes, "image/png", [at(0.25, 0.25), at(0.75, 0.25), at(0.25, 0.75), at(0.75, 0.75), [0.9, 0.9]]);
    // As stored: green, yellow, red, blue. A quarter turn to the right brings the lower left corner up.
    expect(colours.map(hue)).toEqual(["red", "green", "blue", "yellow", "white"]);
  });

  test("photos become pages, the right way up and without losing a dot", async ({ page }) => {
    await open(page, "/jpg-to-pdf/");
    await put(page, [jpgOf("one.jpg", photo(6)), png(300, 200)]);
    await expect(page.locator(".cell")).toHaveCount(2);
    await page.getByRole("radio", { name: "Fit image" }).check();
    await page.getByRole("radio", { name: "None" }).check();
    await page.getByRole("button", { name: "Move picture.png earlier" }).click();
    const { name, bytes } = await saved(page);
    expect(name).toBe("images.pdf");
    const [first, second] = await pages(bytes);
    expect(first.getWidth() / first.getHeight()).toBeCloseTo(1.5, 2);
    expect(second.getWidth() / second.getHeight()).toBeCloseTo(0.5, 2);
    // The photo is in there exactly as it was, not written anew. Only the note of the camera stays out, 36 bytes behind the first two.
    const taken = photo(6);
    const doc = await PDFDocument.load(bytes);
    const whole = doc.context.enumerateIndirectObjects().flatMap(([, one]) => (one instanceof PDFRawStream && String(one.dict.get(PDFName.of("Filter"))) === "/DCTDecode" ? [Buffer.from(one.contents)] : []));
    expect(whole).toHaveLength(1);
    expect(whole[0].equals(Buffer.concat([taken.subarray(0, 2), taken.subarray(38)]))).toBe(true);
    await open(page, "/pdf-to-image/");
    await put(page, [pdfOf("photos.pdf", bytes)]);
    await expect(fileName(page)).toHaveText("photos.pdf");
    const picture = await saved(page, page.getByRole("button", { name: "Download photos_page-2.png" }));
    const { colours } = await dots(page, picture.bytes, "image/png", [[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]]);
    expect(colours.map(hue)).toEqual(["red", "green", "blue", "yellow"]);
  });

  test("a photo keeps the wide range of colours it was taken with", async ({ page }) => {
    await open(page, "/jpg-to-pdf/");
    await put(page, [jpgOf("sunset.jpg", wide()), jpgOf("one.jpg", photo(1))]);
    await expect(page.locator(".cell")).toHaveCount(2);
    const { bytes } = await saved(page);
    await open(page, "/pdf-to-image/");
    await put(page, [pdfOf("photos.pdf", bytes)]);
    await expect(fileName(page)).toHaveText("photos.pdf");
    const picture = await saved(page, page.getByRole("button", { name: "Download photos_page-1.png" }));
    const [colour] = (await dots(page, picture.bytes, "image/png", [[0.5, 0.5]])).colours;
    // Without the profile the bare numbers were shown, 231, 60, 40, and that is pale.
    for (const [index, part] of [251, 31, 16].entries()) expect(Math.abs(colour[index] - part), `${colour}`).toBeLessThanOrEqual(4);
  });

  test("pages become images of exactly the size that was announced", async ({ page }) => {
    await open(page, "/pdf-to-image/");
    await put(page, [pdfOf("turned.pdf", await turned())]);
    await expect(fileName(page)).toHaveText("turned.pdf");
    await page.getByRole("radio", { name: "300 DPI" }).check();
    await expect(page.getByText("Page 1 becomes 1750 × 2479 pixels.")).toBeVisible();
    await page.getByRole("button", { name: "Page 5", exact: true }).click();
    const { name, bytes } = await saved(page, "Download ZIP");
    expect(name).toBe("turned_images.zip");
    const files = unzip(bytes);
    expect(files.map((file) => file.name)).toEqual([1, 2, 3, 4].map((number) => `turned_page-${number}.png`));
    // Written in the head of every PNG: 420 × 595 points at 300 dots per inch, on its side when the page is turned.
    const size = ({ bytes: file }: { bytes: Uint8Array }) => [Buffer.from(file).readUInt32BE(16), Buffer.from(file).readUInt32BE(20)];
    expect(files.map(size)).toEqual([[1750, 2479], [2479, 1750], [1750, 2479], [2479, 1750]]);
    await page.getByRole("radio", { name: "JPEG" }).check();
    await page.getByRole("radio", { name: "72 DPI" }).check();
    const one = await saved(page, page.getByRole("button", { name: "Download turned_page-5.jpg" }));
    // Only the part of the page that readers show: 300 × 400 points.
    expect(await dots(page, one.bytes, "image/jpeg", [])).toMatchObject({ width: 300, height: 400 });
  });

  test("the card of a file is emptied for good", async ({ page }) => {
    await open(page, "/edit-metadata/");
    await put(page, [pdfOf("folds.pdf", await plain(2))]);
    const card = page.getByRole("form", { name: "Document properties" });
    await expect(card.getByLabel("Author")).toHaveValue("Olive Marrow");
    await card.getByLabel("Author").fill("");
    await card.getByLabel("Author").pressSequentially("Basil 地図 Thorn");
    await card.getByLabel("Created").fill("2026-02-03T04:05");
    const first = await saved(page);
    const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
    const task = getDocument({ data: new Uint8Array(first.bytes), verbosity: 0 });
    const { info } = await (await task.promise).getMetadata();
    expect(info).toMatchObject({ Author: "Basil 地図 Thorn", Title: "Sheet book" });
    expect((info as { CreationDate: string }).CreationDate).toMatch(/^D:20260203040500/);
    await task.destroy();
    await page.getByRole("button", { name: "Clear all" }).click();
    const all = await insides((await saved(page)).bytes);
    for (const gone of ["Olive", "Basil", "Sheet book"]) expect(all).not.toContain(gone);
    expect(all).toContain("Sheet 1");
  });

  test("a booklet can be folded: 8 and 1, 2 and 7, 6 and 3, 4 and 5", async ({ page }) => {
    await open(page, "/booklet-pdf/");
    await put(page, [pdfOf("folds.pdf", await plain(7))]);
    await expect(page.locator(".tally")).toContainText("2 sheets of paper");
    await expect(page.locator(".tally")).toContainText("1 page at the end stays empty");
    const { name, bytes } = await saved(page);
    expect(name).toBe("folds_booklet.pdf");
    const sides = await Promise.all([1, 2, 3, 4].map((number) => placesIn(bytes, number)));
    const read = sides.map((side) => side.filter(({ text }) => text.startsWith("Sheet")).sort((a, b) => a.x - b.x).map(({ text, x, page: paper }) => `${text} ${x < paper.width / 2 ? "left" : "right"}`));
    expect(read).toEqual([["Sheet 1 right"], ["Sheet 2 left", "Sheet 7 right"], ["Sheet 6 left", "Sheet 3 right"], ["Sheet 4 left", "Sheet 5 right"]]);
    await page.getByRole("radio", { name: "Pages per sheet" }).check();
    await page.getByRole("radio", { name: "4", exact: true }).check();
    const grid = await saved(page);
    expect(grid.name).toBe("folds_sheets.pdf");
    const [one, two] = [await placesIn(grid.bytes, 1), await placesIn(grid.bytes, 2)];
    expect([one.length, two.length]).toEqual([4, 3]);
  });

  test("what is cropped away is out of the file, the photo on it included", async ({ page }) => {
    await open(page, "/crop-pdf/");
    await put(page, [pdfOf("plans.pdf", await secret())]);
    await expect(fileName(page)).toHaveText("plans.pdf");
    await expect(page.locator(".slip-why")).toHaveText("Draw a frame first, or let the white margins be found.");
    // 50 millimetres are 141.73 points.
    await page.getByRole("spinbutton", { name: "Top", exact: true }).fill("50");
    await page.getByRole("spinbutton", { name: "Right", exact: true }).fill("50");
    await expect(page.locator(".cropped-size")).toHaveText("Page 1: 98 × 160 mm");
    const { bytes } = await saved(page);
    const [first] = await pages(bytes);
    const box = first.getCropBox();
    expect([box.width, box.height].map(Math.round)).toEqual([278, 453]);
    const all = await insides(bytes);
    expect(all).toContain("Stays");
    expect(all).not.toContain("Secret");
    // The photo reached over the edge. What was red and blue lay outside, and no picture in the file shows it any more.
    const pictures = await picturesIn(bytes);
    expect(pictures.length).toBeGreaterThan(0);
    for (const picture of pictures) {
      if (String(picture.dict.get(PDFName.of("Filter"))) !== "/DCTDecode") continue;
      const { colours } = await dots(page, picture.contents, "image/jpeg", [[0.1, 0.1], [0.9, 0.1], [0.1, 0.9], [0.9, 0.9]]);
      expect(colours.map(hue).filter((one) => ["red", "blue", "purple"].includes(one))).toEqual([]);
    }
    await page.getByLabel("Only hide it").check();
    await expect(page.getByText("The part outside stays in the file, and anybody can bring it back.")).toBeVisible();
    expect(await insides((await saved(page)).bytes)).toContain("Secret");
  });

  test("a photo that crosses the edge keeps every point, and only loses weight", async ({ page }) => {
    await open(page, "/crop-pdf/");
    const jpeg = await page.evaluate(async () => {
      const canvas = new OffscreenCanvas(480, 320);
      const brush = canvas.getContext("2d");
      if (!brush) throw new Error("No canvas");
      for (let one = 0; one < 900; one += 1) {
        brush.fillStyle = `hsl(${(one * 47) % 360} 70% ${20 + ((one * 13) % 60)}%)`;
        brush.fillRect((one * 71) % 480, (one * 29) % 320, 40, 24);
      }
      const bytes = new Uint8Array(await (await canvas.convertToBlob({ type: "image/jpeg", quality: 0.8 })).arrayBuffer());
      return btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join(""));
    });
    const doc = await PDFDocument.create();
    doc.addPage([480, 320]).drawImage(await doc.embedJpg(jpeg), { x: 0, y: 0, width: 480, height: 320 });
    await put(page, [pdfOf("photo.pdf", await doc.save())]);
    await expect(fileName(page)).toHaveText("photo.pdf");
    // 113.4 and 85 points. The photo can begin at 112 and 80, where a group of 16 by 16 points does.
    await page.getByRole("spinbutton", { name: "Left", exact: true }).fill("40");
    await page.getByRole("spinbutton", { name: "Top", exact: true }).fill("30");
    const [cut, ...others] = await picturesIn((await saved(page)).bytes);
    expect(others).toEqual([]);
    expect(cut.contents.length).toBeLessThan(Buffer.from(jpeg, "base64").length * 0.7);
    // Away from the edge, where points inside and outside were mixed, both photos are the same for the browser.
    const seen = await page.evaluate(
      async (photos) => {
        const [before, after] = await Promise.all(
          photos.map(async (photo) => {
            const picture = await createImageBitmap(new Blob([Uint8Array.from(atob(photo), (letter) => letter.charCodeAt(0))], { type: "image/jpeg" }));
            const brush = new OffscreenCanvas(picture.width, picture.height).getContext("2d");
            if (!brush) throw new Error("No canvas");
            brush.drawImage(picture, 0, 0);
            return { width: picture.width, height: picture.height, data: brush.getImageData(0, 0, picture.width, picture.height).data };
          }),
        );
        let other = 0;
        for (let y = 20; y < after.height; y += 1)
          for (let x = 20; x < after.width; x += 1) for (let c = 0; c < 3; c += 1) if (after.data[(y * after.width + x) * 4 + c] !== before.data[((y + 80) * before.width + x + 112) * 4 + c]) other += 1;
        return { size: [after.width, after.height], other };
      },
      [jpeg, Buffer.from(cut.contents).toString("base64")],
    );
    expect(seen).toEqual({ size: [368, 240], other: 0 });
  });

  test("white margins are found and measured", async ({ page }) => {
    await open(page, "/crop-pdf/");
    await put(page, [pdfOf("block.pdf", await block())]);
    await expect(fileName(page)).toHaveText("block.pdf");
    await page.getByRole("button", { name: "Find white margins" }).click();
    await page.getByRole("spinbutton", { name: "White that stays" }).fill("0");
    // A black field from 100 to 300 points, 200 to 500 from below, on 400 × 600.
    const read = async (side: string) => Number(await page.getByRole("spinbutton", { name: side, exact: true }).getAttribute("aria-valuenow"));
    await expect.poll(() => read("Left")).toBeCloseTo((100 / 72) * 25.4, 0);
    expect(await read("Top")).toBeCloseTo((100 / 72) * 25.4, 0);
    expect(await read("Right")).toBeCloseTo((100 / 72) * 25.4, 0);
    expect(await read("Bottom")).toBeCloseTo((200 / 72) * 25.4, 0);
    const [first] = await pages((await saved(page)).bytes);
    expect(Math.abs(first.getCropBox().width - 200)).toBeLessThan(3);
    expect(Math.abs(first.getCropBox().height - 300)).toBeLessThan(3);
  });

  test("text comes out column by column", async ({ page }) => {
    await open(page, "/pdf-to-text/");
    await expect(page.locator(".text-blocks").nth(1).locator("p").nth(1)).toContainText("Every map has one correct fold");
    const { name, bytes } = await saved(page, "Download text");
    expect(name).toBe("how-to-refold-a-map_text.txt");
    const text = new TextDecoder().decode(bytes);
    expect(text).toContain("A map leaves the printer folded. That is the last time anybody sees it that way.\n\nEvery map has one correct fold and some four hundred others.");
    expect(text).toContain("it was never like this with the old map.\n\nNone of this is your fault. Paper remembers how it was folded first");
    // A file of one's own, with a page on its side.
    await put(page, [pdfOf("turned.pdf", await turned())]);
    await expect(fileName(page)).toHaveText("turned.pdf");
    await page.getByLabel("Write the page number before each page").check();
    const own = await saved(page, "Download text");
    expect(new TextDecoder().decode(own.bytes)).toBe("Page 1\n\nTurned 0\n\n\nPage 2\n\nTurned 90\n\n\nPage 3\n\nTurned 180\n\n\nPage 4\n\nTurned 270\n\n\nPage 5\n\nInside the frame\n");
  });
});

test.describe("difficult files", () => {
  test("a protected file is not changed, but it can be read", async ({ page }) => {
    await open(page, "/rotate-pdf/");
    await put(page, [pdfOf("contract.pdf", locked())]);
    await expect(page.getByRole("heading", { name: "This PDF is protected against changes" })).toBeVisible();
    await expect(page.locator(".slip-why")).toHaveText("This file cannot be changed.");
    await page.locator(".refusal").getByRole("link", { name: "PDF to Text" }).click();
    await expect(page.locator(".text-blocks")).toContainText("Locked page");
    expect(new TextDecoder().decode((await saved(page, "Download text")).bytes)).toBe("Locked page\n");
  });

  test("a password opens a file for reading, and is stored nowhere", async ({ page }) => {
    // A tool that cannot use the password does not ask for it.
    await open(page, "/crop-pdf/");
    await put(page, [pdfOf("diary.pdf", locked("lintel-and-sons", "Dear diary"))]);
    await expect(page.getByRole("heading", { name: "This PDF needs a password" })).toBeVisible();
    await expect(page.getByLabel("Password")).toHaveCount(0);
    await page.locator(".refusal").getByRole("link", { name: "PDF to Image" }).click();
    await page.getByLabel("Password").fill("wrong");
    await page.getByRole("button", { name: "Open the PDF" }).click();
    await expect(page.getByText("This password does not open the file.")).toBeVisible();
    await page.getByLabel("Password").fill("lintel-and-sons");
    await page.keyboard.press("Enter");
    await expect(page.getByRole("button", { name: "Page 1", exact: true })).toBeVisible();
    const picture = await saved(page, "Download PNG");
    expect(picture.name).toBe("diary_page-1.png");
    expect((await dots(page, picture.bytes, "image/png", [])).width).toBe(875);
    await page.waitForTimeout(800);
    const kept = await keptOnDevice(page);
    expect(kept).toContain("diary.pdf");
    expect(kept).not.toContain("lintel-and-sons");
  });

  test("damage is named, and what can be repaired is", async ({ page }) => {
    await open(page, "/organize-pdf/");
    await put(page, [pdfOf("letter.pdf", damaged.other())]);
    await expect(page.locator(".k-toast").filter({ hasText: "letter.pdf" })).toBeVisible();
    await expect(fileName(page)).toHaveText("how-to-refold-a-map.pdf");
    await put(page, [pdfOf("moved.pdf", await damaged.moved())]);
    await expect(fileName(page)).toHaveText("moved.pdf");
    await page.getByRole("button", { name: "Reverse" }).click();
    expect(await wordsIn((await saved(page)).bytes)).toEqual(["Sheet 3", "Sheet 2", "Sheet 1"]);
  });

  test("a layer that is switched off stays so", async ({ page }) => {
    await open(page, "/merge-pdf/");
    await put(page, [pdfOf("one.pdf", await layers()), pdfOf("two.pdf", await layers())]);
    const { bytes } = await saved(page);
    const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
    const task = getDocument({ data: new Uint8Array(bytes), verbosity: 0 });
    const layer = await (await task.promise).getOptionalContentConfig();
    const seen = [...layer].map(([, group]) => [(group as { name: string }).name, (group as { visible: boolean }).visible]);
    expect(seen).toEqual([["Shown", true], ["Hidden", false], ["Shown", true], ["Hidden", false]]);
    await task.destroy();
  });

  test("300 pages and 100 MB do not hold the window up", async ({ page }, info) => {
    test.setTimeout(240_000);
    const doc = await PDFDocument.create();
    for (let number = 0; number < 300; number += 1) {
      // Noise cannot be packed: 340 KB on every page.
      const picture = doc.context.register(PDFRawStream.of(doc.context.obj({ Type: "XObject", Subtype: "Image", Width: 340, Height: 1000, ColorSpace: "DeviceGray", BitsPerComponent: 8 }), new Uint8Array(randomBytes(340_000))));
      const one = doc.addPage(a5);
      one.node.set(PDFName.of("Resources"), doc.context.obj({ XObject: { I: picture } }));
      one.node.set(PDFName.of("Contents"), doc.context.register(doc.context.stream("q 420 0 0 595 0 0 cm /I Do Q")));
      if (number === 7) one.setRotation(degrees(180));
    }
    const file = info.outputPath("atlas.pdf");
    writeFileSync(file, await doc.save({ useObjectStreams: false }));
    await open(page, "/rotate-pdf/");
    await page.evaluate(() => {
      const own = window as unknown as { longest: number };
      own.longest = 0;
      let last = performance.now();
      const tick = () => {
        const now = performance.now();
        own.longest = Math.max(own.longest, now - last);
        last = now;
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    await put(page, file);
    // Until it is here, the sample cannot be saved by mistake.
    await expect(page.locator(".slip-why")).toHaveText("Opening atlas.pdf…");
    await expect(page.locator(".bar-facts")).toHaveText("300 pages, 102 MB", { timeout: 60_000 });
    await page.getByRole("button", { name: "Left 90°" }).click();
    const [download] = await Promise.all([page.waitForEvent("download", { timeout: 120_000 }), page.getByRole("button", { name: "Download PDF", exact: true }).click()]);
    const longest = await page.evaluate(() => (window as unknown as { longest: number }).longest);
    console.log(`300 pages, 102 MB: the window stood still for ${Math.round(longest)} ms at most`);
    expect(longest).toBeLessThan(1000);
    const { readFileSync } = await import("node:fs");
    const turns = (await pages(new Uint8Array(readFileSync(await download.path())))).map((one) => one.getRotation().angle);
    expect(turns).toHaveLength(300);
    expect(new Set(turns.filter((_, index) => index !== 7))).toEqual(new Set([270]));
    expect(turns[7]).toBe(90);
  });
});

test.describe("work goes on", () => {
  test("a file goes from tool to tool without being saved in between", async ({ page }) => {
    await open(page, "/delete-pages/");
    await put(page, [pdfOf("folds.pdf", await plain(4))]);
    await page.getByRole("button", { name: "Page 1", exact: true }).click();
    await page.getByRole("button", { name: "Use this PDF in…" }).click();
    await page.locator(".next-tools").getByRole("button", { name: "Add Page Numbers" }).click();
    await expect(page).toHaveURL(/\/add-page-numbers\/$/);
    await expect(fileName(page)).toHaveText("folds_edited.pdf");
    // Somebody who takes another tool by the rail is asked what to do with the changes.
    await page.getByRole("spinbutton", { name: "Start at" }).fill("20");
    await page.locator(".rail").getByRole("link", { name: "Reorder Pages" }).click();
    await expect(page.locator(".left-over")).toContainText("Your changes from “Add Page Numbers” are not in this file yet.");
    await page.getByRole("button", { name: "Add them" }).click();
    await expect(fileName(page)).toHaveText("folds_edited_numbered.pdf");
    await page.getByRole("button", { name: "Reverse" }).click();
    expect(await wordsIn((await saved(page)).bytes)).toEqual(["Sheet 4 22", "Sheet 3 21", "Sheet 2 20"]);
    // The files that were made lie on the desk, and the first one still does.
    await page.locator(".tray-button").click();
    await expect(page.locator(".tray-file")).toContainText(["folds_edited_numbered.pdf", "folds_edited.pdf", "folds.pdf", "how-to-refold-a-map.pdf"]);
  });

  test("nothing is lost by a reload right after the last key", async ({ page }) => {
    await open(page, "/text-watermark/");
    await put(page, [pdfOf("folds.pdf", await plain(2))]);
    const words = page.getByLabel("Words of the stamp");
    for (const text of ["BY HAND", "BY FOOT", "BY EAR"]) {
      await words.fill(text);
      await page.reload();
      await settle(page);
      await expect(fileName(page)).toHaveText("folds.pdf");
      if ((await words.inputValue()) !== text) console.log(`Lost ${text}: ${await keptOnDevice(page)}`);
      await expect(words).toHaveValue(text);
    }
    expect((await wordsIn((await saved(page)).bytes))[1]).toContain("BY EAR");
    // The next file begins with the same words: they are remembered with the tool.
    await put(page, [pdfOf("other.pdf", await plain(1, "Other"))]);
    await expect(words).toHaveValue("BY EAR");
  });

  test("after a reload nobody sees the sample before the own file is back", async ({ page }) => {
    await open(page, "/organize-pdf/");
    await put(page, [pdfOf("folds.pdf", await plain(2))]);
    await expect(fileName(page)).toHaveText("folds.pdf");
    // Every file whose name or settings were in view, looked at in each frame. What is pressed for the sample is gone a moment later.
    await page.addInitScript(() => {
      const seen = new Set<string>();
      const look = () => {
        const parts = [...document.querySelectorAll(".tray-name, .drawer")];
        if (parts.some((one) => one.checkVisibility({ visibilityProperty: true }))) seen.add(document.querySelector(".tray-name")?.textContent ?? "");
        requestAnimationFrame(look);
      };
      look();
      Object.assign(window, { seen });
    });
    await page.reload();
    await page.getByRole("button", { name: "Reverse" }).click();
    expect(await wordsIn((await saved(page)).bytes)).toEqual(["Sheet 2", "Sheet 1"]);
    expect(await page.evaluate(() => [...(window as unknown as { seen: Set<string> }).seen])).toEqual(["folds.pdf"]);
  });

  test("the desk can be cleared, and that can be taken back", async ({ page }) => {
    await open(page, "/rotate-pdf/");
    await put(page, [pdfOf("folds.pdf", await plain(2))]);
    await expect(fileName(page)).toHaveText("folds.pdf");
    await page.getByRole("button", { name: "Right 90°" }).click();
    await page.goto("/privacy/");
    await settle(page);
    await expect(page.locator(".kept")).toContainText("folds.pdf");
    await page.getByRole("button", { name: "Clear saved work" }).click();
    await expect(page.locator(".kept")).toContainText("Nothing.");
    await page.locator(".k-toast").getByRole("button", { name: "Undo" }).click();
    await expect(page.locator(".kept")).toContainText("folds.pdf");
    await page.goto("/rotate-pdf/");
    await settle(page);
    await expect(page.getByRole("button", { name: "Page 1, turned by 90°" })).toBeVisible();
    expect((await pages((await saved(page)).bytes)).map((one) => one.getRotation().angle)).toEqual([90, 90]);
  });

  test("a file taken off the desk comes back with one click", async ({ page }) => {
    await open(page, "/rotate-pdf/");
    await put(page, [pdfOf("folds.pdf", await plain(2))]);
    await expect(fileName(page)).toHaveText("folds.pdf");
    await expect.poll(() => filesOnDevice(page)).toBe(1);
    await page.locator(".tray-button").click();
    await page.getByRole("button", { name: "Remove folds.pdf" }).click();
    await page.keyboard.press("Escape");
    await expect(fileName(page)).toHaveText("how-to-refold-a-map.pdf");
    // Taken off the desk is gone from this device, and not only out of sight.
    await expect.poll(() => filesOnDevice(page)).toBe(0);
    await page.locator(".k-toast").getByRole("button", { name: "Undo" }).click();
    await expect(fileName(page)).toHaveText("folds.pdf");
    await expect.poll(() => filesOnDevice(page)).toBe(1);
    await page.getByRole("button", { name: "Right 90°" }).click();
    expect(await pages((await saved(page)).bytes)).toHaveLength(2);
  });

  test("what is cleared is gone, also after a reload", async ({ page }) => {
    await open(page, "/rotate-pdf/");
    await put(page, [pdfOf("folds.pdf", await plain(2, "Quince"))]);
    await expect(fileName(page)).toHaveText("folds.pdf");
    await page.getByRole("button", { name: "Right 90°" }).click();
    await page.goto("/privacy/");
    await settle(page);
    await expect(page.locator(".kept")).toContainText("folds.pdf");
    await page.getByRole("button", { name: "Clear saved work" }).click();
    await expect(page.locator(".kept")).toContainText("Nothing.");
    await expect.poll(() => filesOnDevice(page)).toBe(0);
    await page.reload();
    await settle(page);
    await expect(page.locator(".kept")).toContainText("Nothing.");
    expect(await keptOnDevice(page)).not.toMatch(/folds|Quince/);
    await page.goto("/rotate-pdf/");
    await settle(page);
    await expect(fileName(page)).toHaveText("how-to-refold-a-map.pdf");
  });

  test("a picture taken out of the list goes with the page, and Undo has it until then", async ({ page }) => {
    await open(page, "/jpg-to-pdf/");
    await put(page, [jpgOf("one.jpg", photo(1)), jpgOf("two.jpg", photo(1))]);
    await expect(page.locator(".cell")).toHaveCount(2);
    await page.getByRole("button", { name: "Remove two.jpg" }).click();
    await expect(page.locator(".cell")).toHaveCount(1);
    await undo(page).click();
    await expect(page.locator(".cell")).toHaveCount(2);
    expect(await pages((await saved(page)).bytes)).toHaveLength(2);
    await page.getByRole("button", { name: "Remove two.jpg" }).click();
    expect(await filesOnDevice(page)).toBe(2);
    await page.locator(".rail").getByRole("link", { name: "Merge PDF" }).click();
    await expect(page).toHaveURL(/\/merge-pdf\/$/);
    await expect.poll(() => filesOnDevice(page), { timeout: 15_000 }).toBe(1);
  });

  test("two tabs with different files leave each other's alone", async ({ page, context }) => {
    const other = await context.newPage();
    for (const one of [page, other]) await open(one, "/rotate-pdf/");
    // What changes in the first second counts as done by the page itself, and nobody is that fast.
    await page.waitForTimeout(1500);
    await put(page, [pdfOf("folds.pdf", await plain(2))]);
    await put(other, [pdfOf("letters.pdf", await plain(3))]);
    // Files are put away a moment after a tool closes.
    for (const one of [page, other]) await one.locator(".rail").getByRole("link", { name: "Crop Pages" }).click();
    await page.waitForTimeout(7500);
    expect(await filesOnDevice(page)).toBe(2);
    await other.close();
    await page.goto("/rotate-pdf/");
    await settle(page);
    await expect(fileName(page)).toHaveText("letters.pdf");
    await page.getByRole("button", { name: "Show the other one" }).click();
    await expect(fileName(page)).toHaveText("folds.pdf");
    await page.getByRole("button", { name: "Right 90°" }).click();
    expect((await pages((await saved(page)).bytes)).map((one) => one.getRotation().angle)).toEqual([90, 90]);
  });

  test("a double click saves one file", async ({ page }) => {
    let count = 0;
    page.on("download", () => {
      count += 1;
    });
    await open(page, "/rotate-pdf/");
    await page.getByRole("button", { name: "Right 90°" }).click();
    await page.getByRole("button", { name: "Download PDF", exact: true }).dblclick();
    await page.waitForTimeout(1500);
    expect(count).toBe(1);
    await page.getByRole("button", { name: "Download PDF", exact: true }).click();
    await expect.poll(() => count).toBe(2);
  });

  test("no file and no name leaves the browser", async ({ page }) => {
    const asked: { method: string; url: string; body: number }[] = [];
    page.on("request", (request) => asked.push({ method: request.method(), url: request.url(), body: request.postDataBuffer()?.length ?? 0 }));
    page.on("websocket", (socket) => asked.push({ method: "socket", url: socket.url(), body: 0 }));
    await open(page, "/merge-pdf/");
    await put(page, [pdfOf("very-private.pdf", await form("Olive Marrow")), pdfOf("also-private.pdf", await plain(2))]);
    await saved(page);
    await page.locator(".rail").getByRole("link", { name: "PDF to Image" }).click();
    await put(page, [pdfOf("very-private.pdf", await form("Olive Marrow"))]);
    await saved(page, "Download ZIP");
    const here = new URL(page.url()).origin;
    const outside = asked.filter(({ method, url, body }) => !/^(blob|data):/.test(url) && (method !== "GET" || body > 0 || new URL(url).origin !== here || /private|Olive/i.test(url)));
    expect(asked.length).toBeGreaterThan(20);
    expect(outside).toEqual([]);
  });

  test("the tools go on without a connection", async ({ browser, baseURL }) => {
    test.setTimeout(120_000);
    const context = await browser.newContext({ baseURL, serviceWorkers: "allow", viewport: { width: 1440, height: 900 }, acceptDownloads: true });
    const page = await context.newPage();
    await open(page, "/merge-pdf/");
    await page.waitForFunction(() => document.documentElement.dataset.offline === "ready", undefined, { timeout: 60_000 });
    await expect.poll(() => page.evaluate(async () => Boolean(await caches.match("/privacy/index.txt")))).toBe(true);
    await context.setOffline(true);
    await open(page, "/pdf-to-image/");
    await put(page, [pdfOf("folds.pdf", await plain(2))]);
    await expect(fileName(page)).toHaveText("folds.pdf");
    const picture = await saved(page, page.getByRole("button", { name: "Download folds_page-2.png" }));
    expect((await dots(page, picture.bytes, "image/png", [])).width).toBe(875);
    // The way back lives as long as this page, so the browser must not load the next tool as a new one.
    await page.evaluate(() => Object.assign(window, { stayed: true }));
    await page.locator(".rail").getByRole("link", { name: "Reorder Pages" }).click();
    await page.getByRole("button", { name: "Reverse" }).click();
    expect(await wordsIn((await saved(page)).bytes)).toEqual(["Sheet 2", "Sheet 1"]);
    expect(await page.evaluate(() => "stayed" in window)).toBe(true);
    await context.close();
  });

  test("the home page saves the tools for later when somebody asks for it", async ({ browser, baseURL }) => {
    test.setTimeout(120_000);
    const context = await browser.newContext({ baseURL, serviceWorkers: "allow", viewport: { width: 1440, height: 900 }, acceptDownloads: true });
    const page = await context.newPage();
    await open(page, "/");
    const state = page.locator(".staying-state");
    await page.getByRole("button", { name: "Save the tools on this device" }).click();
    await expect(state).toHaveText("The tools are saved on this device. You can go offline now.", { timeout: 60_000 });
    await context.setOffline(true);
    await open(page, "/crop-pdf/");
    await put(page, [pdfOf("folds.pdf", await plain(2))]);
    await expect(fileName(page)).toHaveText("folds.pdf");
    await page.getByRole("button", { name: "Find white margins" }).click();
    expect(await wordsIn((await saved(page)).bytes)).toEqual(["Sheet 1", "Sheet 2"]);
    await context.close();
  });

  test("a browser that saves nothing for later is not promised anything", async ({ page }) => {
    await open(page, "/");
    await page.getByRole("button", { name: "Save the tools on this device" }).click();
    await expect(page.locator(".staying-state")).toHaveText("The tools are being saved on this device…");
    await expect(page.locator(".staying-state")).toHaveText("This browser does not save the tools for later. They need a connection to open.", { timeout: 30_000 });
  });

  test("everything works with the keyboard alone", async ({ page }) => {
    await open(page, "/organize-pdf/");
    const active = () => page.evaluate(() => document.activeElement?.getAttribute("aria-label"));
    for (let press = 0; press < 40 && (await active()) !== "Page 1"; press += 1) await page.keyboard.press("Tab");
    expect(await active()).toBe("Page 1");
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    expect(await active()).toBe("Page 3");
    await page.keyboard.press("Space");
    await page.keyboard.press("ArrowLeft");
    await page.keyboard.press("ArrowLeft");
    await expect(page.locator(".ghost-label")).toHaveText("Page 3 goes to the front");
    await page.keyboard.press("Space");
    await expect(page.getByRole("button", { name: "Position 1: page 3" })).toBeFocused();
    // Also when it goes the other way, which takes it out of the page for a moment.
    await page.keyboard.press("Space");
    await page.keyboard.press("End");
    await page.keyboard.press("Space");
    await expect(page.getByRole("button", { name: "Position 8: page 3" })).toBeFocused();
    const [download] = await Promise.all([page.waitForEvent("download"), page.keyboard.press("Control+s")]);
    expect(download.suggestedFilename()).toBe("how-to-refold-a-map_reordered.pdf");
  });
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("the settings open below the pages, and the file comes out the same", async ({ page }) => {
    await open(page, "/add-page-numbers/");
    await put(page, [pdfOf("folds.pdf", await plain(3))]);
    await expect(fileName(page)).toHaveText("folds.pdf");
    await page.getByRole("button", { name: "Settings" }).tap();
    await page.getByRole("radio", { name: "Page 1 of 3" }).tap();
    await page.locator(".drawer-button").tap();
    expect(await wordsIn((await saved(page)).bytes)).toEqual(["Sheet 1 Page 1 of 3", "Sheet 2 Page 2 of 3", "Sheet 3 Page 3 of 3"]);
  });

  test("a finger that rests on a page can carry it, and one that moves at once scrolls", async ({ page }) => {
    await open(page, "/organize-pdf/");
    await put(page, [pdfOf("folds.pdf", await plain(6))]);
    await expect(fileName(page)).toHaveText("folds.pdf");
    const client = await page.context().newCDPSession(page);
    const touch = (type: "touchStart" | "touchMove" | "touchEnd", x = 0, y = 0) => client.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y }] });
    const middle = async (number: number) => {
      const box = await sheet(page, number).locator(".sheet").boundingBox();
      if (!box) throw new Error("No page");
      return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    };
    const [from, to] = [await middle(1), await middle(2)];
    await touch("touchStart", from.x, from.y);
    await page.waitForTimeout(450);
    for (let step = 1; step <= 8; step += 1) await touch("touchMove", from.x + ((to.x + 40 - from.x) * step) / 8, from.y + ((to.y - from.y) * step) / 8);
    await expect(page.locator(".ghost-label")).toHaveText("Page 1 goes after page 2");
    await touch("touchEnd");
    await expect(page.getByRole("button", { name: "Position 2: page 1" })).toBeVisible();
    const before = await page.evaluate(() => window.scrollY);
    await touch("touchStart", from.x, 600);
    for (let step = 1; step <= 10; step += 1) await touch("touchMove", from.x, 600 - step * 30);
    await touch("touchEnd");
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(before + 100);
    expect(await wordsIn((await saved(page)).bytes)).toEqual(["Sheet 2", "Sheet 1", "Sheet 3", "Sheet 4", "Sheet 5", "Sheet 6"]);
  });
});

test.describe("in another language", () => {
  test.use({ locale: "de-DE" });
  test("the words in the file are those of the page", async ({ page }) => {
    await open(page, "/add-page-numbers/");
    await expect(page.locator("html")).toHaveAttribute("lang", "de");
    const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.locator(".open-button").click()]);
    await chooser.setFiles([pdfOf("karte.pdf", await plain(2))]);
    await expect(fileName(page)).toHaveText("karte.pdf");
    await page.getByRole("radio", { name: "Seite 1 von 2" }).check();
    const { name, bytes } = await saved(page, page.locator(".slip-save"));
    expect(name).toMatch(/^karte_.+\.pdf$/);
    expect(await wordsIn(bytes)).toEqual(["Sheet 1 Seite 1 von 2", "Sheet 2 Seite 2 von 2"]);
  });
});

/* Files for the tests above */

async function blank(count: number): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  for (let number = 0; number < count; number += 1) doc.addPage(a5);
  return doc.save();
}
async function block(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.addPage([400, 600]).drawRectangle({ x: 100, y: 200, width: 200, height: 300 });
  return doc.save();
}
/** Words that stay and words that go, and a photo that lies across the edge: green and yellow stay, red and blue go. */
async function secret(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const page = doc.addPage(a5);
  page.drawText("Stays", { x: 40, y: 60, size: 20 });
  page.drawText("Secret", { x: 40, y: 540, size: 20 });
  page.drawText("Secret", { x: 330, y: 60, size: 20 });
  // Turned to the left by a quarter, so that its lower half, red and blue, lies at the right.
  const picture = await doc.embedJpg(new Uint8Array(photo(1)));
  page.drawImage(picture, { x: 360, y: 200, width: 160, height: 160, rotate: degrees(90) });
  return doc.save();
}
