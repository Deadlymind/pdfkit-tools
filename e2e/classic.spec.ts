// The classic design keeps no files, so nothing has to move from there. What counts is that no file and no work is
// lost on the way from one design to the other, and that neither design leaves something private in a file that
// people believe to be gone. Runs with both designs behind the real web server.
import { readdirSync, readFileSync } from "node:fs";
import { type BrowserContext, expect, type Page, test } from "@playwright/test";
import { PDFDict, PDFDocument, PDFHexString, PDFName, PDFRawStream } from "pdf-lib";
import { dots, fileName, hue, jpgOf, type Paper, pdfOf, put, saved, sheet } from "./bench";
import { button, type Design, listen, open, press, shows, stored } from "./both/steps";
import { form, insides, oneList, photo, plain, wordsIn } from "./papers";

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

/** Opens a tool of the classic design and gives it these files. */
async function begin(page: Page, route: string, files: Paper[]): Promise<void> {
  await open(page, route, "classic");
  await page.locator('input[type="file"]').first().setInputFiles(files);
  await expect(page.getByText(files[0].name).first()).toBeVisible();
}

test("nothing of a deleted page stays in the file of the classic design", async ({ page }) => {
  const faults = listen(page);
  // One list of drawings for all pages, and a form with answers and comments that belong together over two pages.
  for (const { name, bytes, secrets, left } of [
    { name: "one list.pdf", bytes: await oneList("pages"), secrets: ["TOPSECRET"], left: ["Page 1", "Page 3"] },
    { name: "answers.pdf", bytes: await form(), secrets: ["SECRET-41000", "SECRET-COMMENT"], left: ["Form page 1", "Form page 3"] },
  ]) {
    await begin(page, "/delete-pages/", [pdfOf(name, bytes)]);
    await page.getByRole("checkbox", { name: "Page 2", exact: true }).click();
    await page.getByRole("button", { name: "Delete 1 page", exact: true }).click();
    const made = (await saved(page, "Download")).bytes;
    const words = await wordsIn(made);
    expect(words).toHaveLength(left.length);
    for (const [index, one] of left.entries()) expect(words[index]).toContain(one);
    const [before, after] = [await insides(bytes), await insides(made)];
    for (const secret of secrets) {
      expect(before).toContain(secret);
      expect(after).not.toContain(secret);
    }
  }
  expect(faults).toEqual([]);
});

test("a photo leaves its place and the name of the phone behind in the classic design", async ({ page }) => {
  const faults = listen(page);
  const [note, film] = [Buffer.from("GPS 48.8584N 2.2945E, phone of Anna"), Buffer.from("ftypmp42 A FILM WITH SOUND")];
  const taken = photo(6);
  // Behind the note on how the phone was held, which takes 36 bytes after the first two.
  const noted = Buffer.concat([taken.subarray(0, 38), Buffer.from([0xff, 0xfe, 0, note.length + 2]), note, taken.subarray(38), film]);
  const inside = async (bytes: Uint8Array) =>
    (await PDFDocument.load(bytes)).context
      .enumerateIndirectObjects()
      .flatMap(([, one]) => (one instanceof PDFRawStream ? [Buffer.from(one.contents).toString("latin1")] : []))
      .join("\n");
  const paper = await PDFDocument.create();
  paper.addPage([420, 595]);

  await begin(page, "/jpg-to-pdf/", [jpgOf("beach.jpg", noted)]);
  await page.getByRole("button", { name: "Convert to PDF" }).click();
  const album = (await saved(page, "Download")).bytes;
  await begin(page, "/image-watermark/", [pdfOf("letter.pdf", await paper.save())]);
  await page.locator('input[type="file"]').last().setInputFiles(jpgOf("beach.jpg", noted));
  await expect(page.getByText("beach.jpg")).toBeVisible();
  await page.getByRole("button", { name: "Add watermark" }).click();
  const stamped = (await saved(page, "Download")).bytes;
  for (const bytes of [album, stamped]) for (const secret of ["GPS", "phone of Anna", "A FILM"]) expect(await inside(bytes)).not.toContain(secret);

  // The new design paints both files, and Chrome tells the colours. Held upright, red is at the top left.
  for (const [name, bytes, x, y] of [["album", album, 0.25, 0.25], ["stamped", stamped, 0.06, 0.08]] as const) {
    await open(page, "/pdf-to-image/", "new");
    await put(page, [pdfOf(`${name}.pdf`, bytes)]);
    await expect(fileName(page)).toHaveText(`${name}.pdf`);
    const picture = await saved(page, page.getByRole("button", { name: `Download ${name}_page-1.png` }));
    const { colours } = await dots(page, picture.bytes, "image/png", [[0.5 - x, 0.5 - y], [0.5 + x, 0.5 - y], [0.5 - x, 0.5 + y], [0.5 + x, 0.5 + y]]);
    // The stamp is half see-through, so the white of the paper is taken off first.
    expect(colours.map((colour) => hue(colour.map((part) => (part - Math.min(...colour)) * 2))), name).toEqual(["red", "green", "blue", "yellow"]);
  }
  expect(faults).toEqual([]);
});

test("what is cleared in the classic design cannot be read in the file any more", async ({ page }) => {
  const faults = listen(page);
  const doc = await PDFDocument.create();
  doc.addPage([420, 595]);
  // Written twice, as programs do that hang changes on at the end of a file. One entry is of the program itself.
  doc.setAuthor("Anna Formername");
  const next = PDFDict.withContext(doc.context);
  for (const [name, value] of [["Title", "Report"], ["Author", "Anna Newname"], ["Company", "HIDDEN LTD"]]) next.set(PDFName.of(name), PDFHexString.fromText(value));
  doc.context.trailerInfo.Info = doc.context.register(next);
  const bytes = await doc.save();
  const names = ["Anna Formername", "Anna Newname", "HIDDEN LTD"];
  const before = await insides(bytes);
  for (const name of names) expect(before).toContain(name);

  await begin(page, "/edit-metadata/", [pdfOf("report.pdf", bytes)]);
  await expect(page.getByLabel("Author", { exact: true })).toHaveValue("Anna Newname");
  // A change of one entry leaves the entry of the program alone.
  await page.getByLabel("Author", { exact: true }).fill("Bo");
  await page.getByRole("button", { name: "Save metadata" }).click();
  const changed = await insides((await saved(page, "Download")).bytes);
  for (const name of ["Report", "Bo", "HIDDEN LTD"]) expect(changed).toContain(name);
  for (const name of names.slice(0, 2)) expect(changed).not.toContain(name);

  await begin(page, "/edit-metadata/", [pdfOf("report.pdf", bytes)]);
  await expect(page.getByLabel("Author", { exact: true })).toHaveValue("Anna Newname");
  await page.getByRole("button", { name: "Clear all" }).click();
  await page.getByRole("button", { name: "Save metadata" }).click();
  const cleared = await insides((await saved(page, "Download")).bytes);
  for (const name of ["Report", ...names]) expect(cleared).not.toContain(name);
  expect(faults).toEqual([]);
});

test("both designs take pages apart with the same engine", () => {
  // A repair in one of them has to be made in the other one, too.
  const classic = "../../../classic/src/lib/pdf/engine";
  const files = readdirSync(classic);
  expect(files.length).toBeGreaterThan(5);
  for (const file of files) expect(readFileSync(`${classic}/${file}`, "utf8"), file).toBe(readFileSync(`../../src/engine/${file}`, "utf8"));
});
