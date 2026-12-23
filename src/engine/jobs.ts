// Everything the engine can be asked for. A job is plain data: it can be sent to the worker, compared with the last
// one, and kept with the work on this device. Files are named by their id and handed over separately, once.
import type { Sample } from "@/sample/about";
import { makeSample } from "@/sample/make";
import { type Chapter, chaptersOf } from "./chapters";
import type { CutPhoto } from "./cut";
import { crop, type CropJob } from "./crop";
import { type Note, notesOf } from "./copy";
import { load } from "./document";
import { frameOf, type Size } from "./frame";
import { type Info, readInfo, writeInfo } from "./info";
import type { SheetLook } from "./impose";
import { merge, pick, rotate, split, type Tell, type Written } from "./pages";
import { pagesFromPictures } from "./pictures";
import type { PicturePage } from "./place";
import type { PageRange } from "./ranges";
import { sheets } from "./sheets";
import { number, type NumberJob, type Picture, type PictureJob, type PictureKind, type Repaint, stampPicture, stampText, type TextJob } from "./stamp";

/** A picture that is kept under an id, as files are. */
export type PictureRef = { id: string; name: string; kind: PictureKind | "other" };
type On = { file: string; name: string };
export type Job =
  | { do: "sample"; which: Sample }
  | ({ do: "look" } & On)
  | { do: "merge"; parts: (On & { title: string; pages: number[] })[]; marks: boolean; odd: boolean }
  | ({ do: "pick"; pages: number[] } & On)
  | ({ do: "split"; parts: PageRange[] } & On)
  | ({ do: "rotate"; turns: number[] } & On)
  | { do: "pictures"; pictures: PictureRef[]; look: PicturePage }
  | ({ do: "number"; look: NumberJob } & On)
  | ({ do: "words"; look: TextJob } & On)
  | ({ do: "seal"; picture: PictureRef; look: PictureJob } & On)
  | ({ do: "read" } & On)
  | ({ do: "info"; info: Omit<Info, "packet"> } & On)
  | ({ do: "sheets"; look: SheetLook } & On)
  | ({ do: "crop"; look: CropJob } & On);

export type Made = {
  files: { bytes: Uint8Array; pages: number }[];
  notes: Note[];
  /** Pages that need to be painted before they can be cut. */
  unsure?: number[];
  /** Pages that the browser could only paint smaller than asked. */
  smaller?: number[];
  info?: Info;
  /** The pages as they are shown, and the bookmarks that lead to them. */
  sizes?: Size[];
  chapters?: Chapter[];
};
/** What the engine needs from outside: files by their id, and a browser that can paint. */
export type Hands = { bytes: (id: string) => Promise<Uint8Array>; repaint?: Repaint; cutPhoto?: CutPhoto; tell?: Tell };

/** The ids of all files a job works with. */
export function filesOf(job: Job): string[] {
  if (job.do === "sample") return [];
  if (job.do === "merge") return job.parts.map(({ file }) => file);
  if (job.do === "pictures") return job.pictures.map(({ id }) => id);
  return job.do === "seal" ? [job.file, job.picture.id] : [job.file];
}

const one = ({ bytes, pages, notes }: Written): Made => ({ files: [{ bytes, pages }], notes });

export async function run(job: Job, { bytes, repaint, cutPhoto, tell = () => undefined }: Hands): Promise<Made> {
  const open = async ({ file, name }: On) => load(await bytes(file), name);
  const pictureOf = async ({ id, name, kind }: PictureRef): Promise<Picture> => {
    const data = await bytes(id);
    // Other kinds are painted first. An empty JPEG cannot be read, and that is what sends it there.
    return { name, bytes: data, kind: kind === "png" ? "png" : "jpeg" };
  };
  switch (job.do) {
    case "sample":
      return { files: [{ bytes: await makeSample(job.which), pages: job.which === "book" ? 8 : 2 }], notes: [] };
    case "look": {
      const doc = await open(job);
      const sizes = doc.getPages().map((page) => {
        const { width, height } = frameOf(page);
        return { width, height };
      });
      return { files: [], notes: notesOf(doc), sizes, chapters: chaptersOf(doc) };
    }
    case "merge": {
      const parts = [];
      for (const part of job.parts) parts.push({ doc: await open(part), pages: part.pages, title: part.title });
      return one(await merge(parts, job, tell));
    }
    case "pick":
      return one(await pick(await open(job), job.pages));
    case "split": {
      const files = await split(await open(job), job.parts, tell);
      return { files: files.map(({ bytes: made, pages }) => ({ bytes: made, pages })), notes: [...new Set(files.flatMap(({ notes }) => notes))] };
    }
    case "rotate":
      return one(await rotate(await open(job), job.turns));
    case "pictures": {
      const pictures: Picture[] = [];
      for (const picture of job.pictures) pictures.push(await pictureOf(picture));
      return one(await pagesFromPictures(pictures, job.look, repaint, tell));
    }
    case "number":
      return one(await number(await open(job), job.look, tell));
    case "words":
      return one(await stampText(await open(job), job.look, tell));
    case "seal":
      return one(await stampPicture(await open(job), await pictureOf(job.picture), job.look, repaint, tell));
    case "read":
      return { files: [], notes: [], info: readInfo(await open(job)) };
    case "info":
      return one(await writeInfo(await open(job), job.info));
    case "sheets":
      return one(await sheets(await open(job), job.look, tell));
    case "crop": {
      const { unsure, ...made } = await crop(await open(job), job.look, cutPhoto, tell);
      return { ...one(made), unsure };
    }
  }
}
