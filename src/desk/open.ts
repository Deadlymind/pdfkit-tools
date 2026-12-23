// Takes a file that somebody brought, looks into it, and tells what is wrong with it before anybody works on it.
import { looksLikePdf, protectedText } from "@/engine/before";
import { notesInPicture } from "@/engine/exif";
import type { PictureRef } from "@/engine/jobs";
import { type Say, Trouble, troubleOf } from "@/engine/say";
import { NeedsPassword, sizesOf } from "./pdfjs";
import type { Paper, PictureItem } from "./desk";
import { arrive, forgetFiles, keepFile } from "./store";
import { runJob } from "./work";

async function bytesIn(file: File): Promise<Uint8Array<ArrayBuffer>> {
  const { name } = file;
  if (!file.size) throw new Trouble("“{name}” is empty.", { name });
  try {
    return new Uint8Array(await file.arrayBuffer());
  } catch {
    throw new Trouble("The file could not be read. It may have been moved, deleted or is not accessible.");
  }
}

export async function paperFrom(file: File): Promise<Paper> {
  const { name, size } = file;
  const bytes = await bytesIn(file);
  if (!looksLikePdf(bytes)) throw new Trouble("“{name}” does not contain PDF data. It may be damaged or mislabeled.", { name });
  const id = keepFile(bytes);
  const paper: Paper = { id, name, size, pages: [] };
  try {
    const { sizes = [], chapters = [], notes } = await runJob({ do: "look", file: id, name }, { soon: true });
    return { ...paper, pages: sizes, ...(chapters.length ? { chapters } : {}), ...(notes.length ? { notes } : {}) };
  } catch (error) {
    const said = troubleOf(error);
    // PDF.js can show what the engine must not or cannot change.
    try {
      const { pages } = await sizesOf(id);
      return { ...paper, pages, locked: said.text === protectedText ? "change" : "hurt" };
    } catch (second) {
      if (second instanceof NeedsPassword) return { ...paper, locked: "open" };
      forgetFiles([id]);
      throw new Trouble(said.text, said.values);
    }
  }
}

/* Pictures */

export const isPdf = (file: File): boolean => /\.pdf$/i.test(file.name) || file.type === "application/pdf";
export const pictureEndings = ".jpg,.jpeg,.png,.webp,.avif,.gif,image/jpeg,image/png,image/webp,image/avif,image/gif";
const starts = (bytes: Uint8Array, ...mark: number[]) => mark.every((one, at) => bytes[at] === one);
const kindOf = (bytes: Uint8Array): PictureRef["kind"] => (starts(bytes, 0xff, 0xd8, 0xff) ? "jpeg" : starts(bytes, 0x89, 0x50, 0x4e, 0x47) ? "png" : "other");

export async function pictureFrom(file: File): Promise<PictureItem> {
  const { name, size, type } = file;
  const bytes = await bytesIn(file);
  let shown: ImageBitmap;
  try {
    // As people see it: phones store photos on their side and note down how to turn them.
    shown = await createImageBitmap(new Blob([bytes], { type }));
  } catch {
    throw new Trouble("“{name}” could not be read as an image.", { name });
  }
  const { width, height } = shown;
  shown.close();
  const { dpi } = notesInPicture(bytes);
  return { id: keepFile(bytes), name, kind: kindOf(bytes), width, height, size, ...(dpi ? { dpi } : {}) };
}

/** Opens several files one after the other. What cannot be opened is told, and the others go on. */
export async function openAll<T>(files: readonly File[], open: (file: File) => Promise<T>): Promise<{ good: T[]; bad: Say[] }> {
  const good: T[] = [];
  const bad: Say[] = [];
  for (const file of files) {
    arrive(file.name);
    try {
      good.push(await open(file));
    } catch (error) {
      bad.push(troubleOf(error));
    }
  }
  arrive("");
  return { good, bad };
}
