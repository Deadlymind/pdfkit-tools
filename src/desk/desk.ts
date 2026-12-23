// What a desk is: the PDF that lies on it, the files beside it, and what each tool was doing with them. Here are
// only the rules. The desk of this page and the files themselves are in store.ts.
import type { Chapter } from "@/engine/chapters";
import type { Note } from "@/engine/copy";
import type { Job, PictureRef } from "@/engine/jobs";
import { about, type Sample } from "@/sample/about";
import { paper as a5 } from "@/sample/book";
import type { ToolSlug } from "@/tools/list";

export type Look = { width: number; height: number };
export type Paper = {
  id: string;
  name: string;
  /** Bytes. */
  size: number;
  /** Every page as it is shown, in points. Empty while a file needs a password to open. */
  pages: Look[];
  sample?: Sample;
  /** It can only be looked at: protected against changes, damaged, or behind a password that nobody gave yet. */
  locked?: "change" | "hurt" | "open";
  chapters?: Chapter[];
  /** What it holds that a change may break, such as a signature. */
  notes?: Note[];
  /** The tool that made it. */
  made?: ToolSlug;
  /** Files that were opened together know their group, and their place in it. */
  group?: string;
  place?: number;
};
export type PictureItem = PictureRef & Look & { size: number; /** Dots per inch, when the picture says so. */ dpi?: number };

/** What a tool was doing. `on` names the paper, or is empty for tools with a list of their own. */
export type Work = { tool: ToolSlug; on: string; value: unknown };
/** Something that is ready to be saved and has not been: the next tool offers to take it along. */
export type Open = { tool: ToolSlug; on: string; job: Job; name: string };
export type Desk = {
  /** The paper on the desk. */
  on: string;
  /** The ones used last come first. */
  tray: Paper[];
  work: Work[];
  open: Open | null;
  /** How wide the pages lie on the desk of each tool, in pixels. */
  wide?: Partial<Record<ToolSlug, number>>;
};

const sample = (which: Sample): Paper => {
  const { file, size, pages, chapters } = about[which];
  return { id: `sample-${which}`, name: file, size, pages: Array.from({ length: pages }, () => a5), sample: which, ...(chapters.length ? { chapters } : {}) };
};
export const samples = { book: sample("book"), letter: sample("letter") };
export const samplePictures: PictureItem[] = [
  { id: "/samples/harbour.jpg", name: "harbour.jpg", kind: "jpeg", width: 1500, height: 1000, size: 39586, dpi: 150 },
  { id: "/samples/receipt.jpg", name: "receipt.jpg", kind: "jpeg", width: 900, height: 1200, size: 54699, dpi: 120 },
  { id: "/samples/route.png", name: "route.png", kind: "png", width: 1200, height: 1200, size: 35588, dpi: 150 },
];
export const sampleSeal: PictureItem = { id: "/samples/seal.png", name: "seal.png", kind: "png", width: 800, height: 800, size: 37606 };
export const isSample = (id: string): boolean => id.startsWith("sample-") || id.startsWith("/samples/");

export const untouched: Desk = { on: samples.book.id, tray: [], work: [], open: null };

/** A file as a list names it. */
export type Named = Pick<Paper, "id" | "name" | "size">;
/** The files in the list of a tool, or the picture that it stamps with. */
export function filesIn(value: unknown): Named[] {
  const { files = [], picture } = (value ?? {}) as { files?: (Named & { paper?: Paper })[]; picture?: Named };
  return [...files.map((one) => one.paper ?? one), ...(picture ? [picture] : [])].filter(({ id }) => !isSample(id));
}
/** Every file that the desk or one of its tools needs, each of them once. */
export function filesOn(desk: Desk): Named[] {
  const all = [...desk.tray, ...desk.work.flatMap(({ value }) => filesIn(value))];
  return [...new Map(all.map((one) => [one.id, one])).values()];
}

/** What was opened together with this paper, itself included and in that order, without the files that cannot be changed. */
export function together(desk: Desk, paper: Paper): Paper[] {
  const all = paper.group ? desk.tray.filter(({ group }) => group === paper.group) : paper.sample ? [] : [paper];
  return all.filter(({ locked }) => !locked).sort((a, b) => (a.place ?? 0) - (b.place ?? 0));
}

/** The desk without some papers, and without what the tools did to them. The next one in the tray takes their place. */
export function without(desk: Desk, goes: (paper: Paper) => boolean): Desk {
  const tray = desk.tray.filter((one) => !goes(one));
  if (tray.length === desk.tray.length) return desk;
  const here = new Set(tray.map(({ id }) => id));
  const stays = (id: string) => !id || isSample(id) || here.has(id);
  return { ...desk, tray, on: stays(desk.on) ? desk.on : (tray[0]?.id ?? samples.book.id), work: desk.work.filter(({ on }) => stays(on)), open: desk.open && stays(desk.open.on) ? desk.open : null };
}
/** Puts a paper back in its place, with everything the tools had done to it. */
export function withAgain(desk: Desk, before: Desk, id: string): Desk {
  const place = before.tray.findIndex((one) => one.id === id);
  if (place < 0 || desk.tray.some((one) => one.id === id)) return desk;
  return { ...desk, tray: [...desk.tray.slice(0, place), before.tray[place], ...desk.tray.slice(place)], on: before.on === id ? id : desk.on, work: [...before.work.filter(({ on }) => on === id), ...desk.work] };
}
/** Puts papers into the tray, before the ones that are there, and one of them on the desk. */
export function withPapers(desk: Desk, papers: readonly Paper[], on = desk.on): Desk {
  const added = new Set(papers.map(({ id }) => id));
  return tidied({ ...desk, on, tray: [...papers, ...desk.tray.filter(({ id }) => !added.has(id))] });
}
/** Lays a paper on the desk that is in the tray already. */
export function laid(desk: Desk, id: string): Desk {
  if (desk.on === id) return desk;
  const paper = desk.tray.find((one) => one.id === id);
  return { ...desk, on: id, tray: paper ? [paper, ...desk.tray.filter((one) => one !== paper)] : desk.tray };
}

const most = { files: 12, bytes: 300_000_000, work: 40 };
/** Too many papers, or too large together: the ones that nobody has used for the longest time go. The one on the desk stays, with all that were opened together with it. */
function tidied(desk: Desk): Desk {
  const kept = desk.tray.find(({ id }) => id === desk.on)?.group;
  let [count, sum] = [0, 0];
  return without(desk, ({ id, size, group }) => {
    count += 1;
    sum += size;
    const stays = id === desk.on || (kept !== undefined && group === kept);
    return !stays && (count > most.files || sum > most.bytes);
  });
}

export const workOf = (desk: Desk, tool: ToolSlug, on: string): unknown => desk.work.find((one) => one.tool === tool && one.on === on)?.value;
/** The settings a tool had the last time, with whatever file. */
export const lastWork = (desk: Desk, tool: ToolSlug): unknown => desk.work.find((one) => one.tool === tool)?.value;
export function withWork(desk: Desk, tool: ToolSlug, on: string, value: unknown): Desk {
  if (workOf(desk, tool, on) === value) return desk;
  return { ...desk, work: [{ tool, on, value }, ...desk.work.filter((one) => one.tool !== tool || one.on !== on)].slice(0, most.work) };
}
