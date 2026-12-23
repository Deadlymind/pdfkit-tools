// What the tests do at the bench: bring files, save them, and take the results apart with other means than the app has.
import { readFileSync } from "node:fs";
import { inflateRawSync } from "node:zlib";
import { expect, type Locator, type Page } from "@playwright/test";
import { settle } from "./site";

export type Paper = { name: string; mimeType: string; buffer: Buffer };
export const pdfOf = (name: string, bytes: Uint8Array): Paper => ({ name, mimeType: "application/pdf", buffer: Buffer.from(bytes) });
export const jpgOf = (name: string, bytes: Uint8Array): Paper => ({ name, mimeType: "image/jpeg", buffer: Buffer.from(bytes) });

export async function open(page: Page, route: string): Promise<void> {
  await page.goto(route);
  await settle(page);
}

/** Presses the button that asks for files, and chooses these. Goes on when the page has them, or says why not. */
export async function put(page: Page, files: Paper[] | string): Promise<void> {
  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: /^(Open a PDF|Add PDF files|Add images)$/ }).first().click()]);
  await chooser.setFiles(files);
  if (typeof files === "string") return;
  // Two tools have a list, to which all of them are added. Elsewhere the first one is laid on the desk.
  const { name } = files[/\/(merge-pdf|jpg-to-pdf)\//.test(page.url()) ? files.length - 1 : 0];
  await expect(page.locator(".tray-name, .mat-name, .bundle h2, .cell, .stamp-picture, .k-toast").filter({ hasText: name, hasNotText: /Opening/ }).first()).toBeVisible();
}

export type Saved = { name: string; bytes: Uint8Array };
/** Presses a button and catches the file that comes down. */
export async function saved(page: Page, button: string | Locator = "Download PDF"): Promise<Saved> {
  const what = typeof button === "string" ? page.getByRole("button", { name: button, exact: true }) : button;
  const [download] = await Promise.all([page.waitForEvent("download", { timeout: 50_000 }), what.click()]);
  return { name: download.suggestedFilename(), bytes: new Uint8Array(readFileSync(await download.path())) };
}

/** Reads a ZIP by hand, from its table of contents. */
export function unzip(bytes: Uint8Array): Saved[] {
  const whole = Buffer.from(bytes);
  const end = whole.lastIndexOf(Buffer.from("504b0506", "hex"));
  expect(end).toBeGreaterThan(0);
  let at = whole.readUInt32LE(end + 16);
  return Array.from({ length: whole.readUInt16LE(end + 10) }, () => {
    const [way, size, letters, extra, note, start] = [whole.readUInt16LE(at + 10), whole.readUInt32LE(at + 20), whole.readUInt16LE(at + 28), whole.readUInt16LE(at + 30), whole.readUInt16LE(at + 32), whole.readUInt32LE(at + 42)];
    const name = whole.toString("utf8", at + 46, at + 46 + letters);
    const from = start + 30 + whole.readUInt16LE(start + 26) + whole.readUInt16LE(start + 28);
    const data = whole.subarray(from, from + size);
    at += 46 + letters + extra + note;
    return { name, bytes: new Uint8Array(way === 8 ? inflateRawSync(data) : data) };
  });
}

/** The size of a picture and its colours at some places, given as shares of its width and height. Chrome reads it. */
export async function dots(page: Page, bytes: Uint8Array, type: string, places: [number, number][]): Promise<{ width: number; height: number; colours: number[][] }> {
  return page.evaluate(
    async ({ data, kind, at }) => {
      const picture = await createImageBitmap(new Blob([Uint8Array.from(atob(data), (letter) => letter.charCodeAt(0))], { type: kind }));
      const canvas = new OffscreenCanvas(picture.width, picture.height);
      const brush = canvas.getContext("2d");
      if (!brush) throw new Error("No canvas");
      brush.drawImage(picture, 0, 0);
      return { width: picture.width, height: picture.height, colours: at.map(([x, y]) => [...brush.getImageData(Math.floor(x * (picture.width - 1)), Math.floor(y * (picture.height - 1)), 1, 1).data].slice(0, 3)) };
    },
    { data: Buffer.from(bytes).toString("base64"), kind: type, at: places },
  );
}
/** The name of a strong colour: red, green, blue, yellow, white or black. */
export function hue([red, green, blue]: number[]): string {
  const [r, g, b] = [red > 128, green > 128, blue > 128];
  if (r && g && b) return "white";
  return r && g ? "yellow" : r && b ? "purple" : g && b ? "cyan" : r ? "red" : g ? "green" : b ? "blue" : "black";
}

/** Takes something with the mouse and puts it down before or after something else. */
export async function drag(page: Page, from: Locator, to: Locator, where: "before" | "after", put = true): Promise<void> {
  const [a, b] = [await from.boundingBox(), await to.boundingBox()];
  if (!a || !b) throw new Error("Nothing to drag");
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(a.x + a.width / 2 + 14, a.y + a.height / 2 + 4, { steps: 3 });
  await page.mouse.move(b.x + b.width * (where === "before" ? 0.15 : 0.85), b.y + b.height / 2, { steps: 10 });
  if (put) await page.mouse.up();
}

/** The words the app has for a size: from 10 on without a fraction. */
export function sizeInWords({ length }: Uint8Array): string {
  if (length < 1000) return `${length} B`;
  const value = length / 1000;
  return `${Number(value.toFixed(value < 10 ? 1 : 0))} KB`;
}
/** The slip says how large the new file is, once it has been worked out. */
export const sizeSaid = (page: Page): Locator => page.locator(".slip-facts tr:last-child td").last();
/** The name of the file on the desk. */
export const fileName = (page: Page): Locator => page.locator(".tray-name");
/** A page on the bench, counted from 1. */
export const sheet = (page: Page, number: number): Locator => page.locator(".cell").nth(number - 1);
