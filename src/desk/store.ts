// The desk: which PDF lies on it, the files beside it, and what each tool was doing with them. All pages of the
// site share it, so that a file goes from tool to tool without being opened again. The light part of it is kept
// with the draft of the kit, the files themselves one by one under their ids.
import { useSyncExternalStore } from "react";
import type { Chapter } from "@/engine/chapters";
import type { Note } from "@/engine/copy";
import type { Job, PictureRef } from "@/engine/jobs";
import { edited, readKey, removeKeys, writeKey, writeKeys } from "@/kit";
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
  at: number;
  sample?: Sample;
  /** It can only be looked at: protected against changes, damaged, or behind a password that nobody gave yet. */
  locked?: "change" | "hurt" | "open";
  chapters?: Chapter[];
  /** What it holds that a change may break, such as a signature. */
  notes?: Note[];
  /** The tool that made it. */
  made?: ToolSlug;
};
export type PictureItem = PictureRef & Look & { size: number; /** Dots per inch, when the picture says so. */ dpi?: number };

/** What a tool was doing. `on` names the paper, or is empty for tools with a list of their own. */
export type Work = { tool: ToolSlug; on: string; at: number; value: unknown };
/** Something that is ready to be saved and has not been: the next tool offers to take it along. */
export type Open = { tool: ToolSlug; on: string; job: Job; name: string };
export type Desk = {
  /** The paper on the desk. */
  on: string;
  tray: Paper[];
  work: Work[];
  pictures: PictureItem[];
  open: Open | null;
  /** How wide the pages lie on the desk of each tool, in pixels. */
  wide?: Partial<Record<ToolSlug, number>>;
};

const sample = (which: Sample): Paper => {
  const { file, size, pages, chapters } = about[which];
  return { id: `sample-${which}`, name: file, size, pages: Array.from({ length: pages }, () => a5), at: 0, sample: which, ...(chapters.length ? { chapters } : {}) };
};
export const samples = { book: sample("book"), letter: sample("letter") };
export const samplePictures: PictureItem[] = [
  { id: "/samples/harbour.jpg", name: "harbour.jpg", kind: "jpeg", width: 1500, height: 1000, size: 39586, dpi: 150 },
  { id: "/samples/receipt.jpg", name: "receipt.jpg", kind: "jpeg", width: 900, height: 1200, size: 54699, dpi: 120 },
  { id: "/samples/route.png", name: "route.png", kind: "png", width: 1200, height: 1200, size: 35588, dpi: 150 },
];
export const sampleSeal: PictureItem = { id: "/samples/seal.png", name: "seal.png", kind: "png", width: 800, height: 800, size: 37606 };

export const untouched: Desk = { on: samples.book.id, tray: [], work: [], pictures: [], open: null };

let desk = untouched;
/** False until the stored desk has been read. */
let ready = false;
/** Goes up when a stored desk takes the place of this one: every tool then starts from what it finds there. */
let round = 0;
const listeners = new Set<() => void>();
const tell = () => {
  for (const listener of listeners) listener();
};
const listen = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export const deskNow = (): Desk => desk;
export const useDesk = (): Desk => useSyncExternalStore(listen, deskNow, () => untouched);
export const useReady = (): boolean => useSyncExternalStore(listen, () => ready, () => false);
export function markReady(): void {
  if (ready) return;
  ready = true;
  tell();
}
export const useRound = (): number => useSyncExternalStore(listen, () => round, () => 0);
export function restoreDesk(kept: Desk): void {
  round += 1;
  // The untouched desk itself, and not a copy of it: that is how the keeper knows that there is nothing to keep.
  setDesk(() => (kept === untouched ? untouched : { ...untouched, ...kept }));
}
export function setDesk(change: (now: Desk) => Desk): void {
  const next = change(desk);
  if (next === desk) return;
  desk = next;
  tell();
}

/* What is being opened. Until it is here, nobody should save the paper that still lies on the desk by mistake. */

let arriving = "";
let begins: ReturnType<typeof setTimeout> | undefined;
export const useArriving = (): string => useSyncExternalStore(listen, () => arriving, () => "");
/** Most files are here in no time, and then nothing has to change its looks. */
export function arrive(name: string): void {
  clearTimeout(begins);
  const now = () => {
    if (arriving === name) return;
    arriving = name;
    tell();
  };
  if (name && !arriving) begins = setTimeout(now, 200);
  else now();
}

/** Papers whose password somebody gave on this visit. Nothing of that is stored, so the next visit asks again. */
const unlocked = new Map<string, Paper>();
export function openLocked(id: string, pages: Look[]): void {
  const paper = desk.tray.find((one) => one.id === id);
  if (!paper) return;
  unlocked.set(id, { ...paper, pages, locked: "change" });
  setDesk((now) => ({ ...now }));
}
export const paperOf = (now: Desk, id: string): Paper | undefined => (id === samples.book.id ? samples.book : id === samples.letter.id ? samples.letter : (unlocked.get(id) ?? now.tray.find((one) => one.id === id)));
export const onDesk = (now: Desk): Paper => paperOf(now, now.on) ?? samples.book;
export const isSample = (id: string): boolean => id.startsWith("sample-") || id.startsWith("/samples/");

/* The files themselves */

const fileKey = (id: string) => `desk.file.${id}`;
const memory = new Map<string, Promise<Uint8Array<ArrayBuffer>>>();
/** Makes the sample files. Set by work.ts, which knows the worker. */
let makeSample: (which: Sample) => Promise<Uint8Array<ArrayBuffer>> = () => Promise.reject(new Error("There is no engine yet."));
export const setSampleMaker = (make: typeof makeSample): void => {
  makeSample = make;
};

export function bytesOf(id: string): Promise<Uint8Array<ArrayBuffer>> {
  let found = memory.get(id);
  if (!found) {
    found = (async () => {
      if (id === samples.book.id || id === samples.letter.id) return makeSample(id === samples.book.id ? "book" : "letter");
      if (id.startsWith("/samples/")) return new Uint8Array(await (await fetch(`${id}?look=new`, { credentials: "omit" })).arrayBuffer());
      const blob = await readKey<Blob>(fileKey(id));
      if (!blob) throw new Error("This file is no longer on this device.");
      return new Uint8Array(await blob.arrayBuffer());
    })();
    memory.set(id, found);
    found.catch(() => memory.delete(id));
  }
  return found;
}

export const newId = (): string => Math.random().toString(36).slice(2, 10);

/** Keeps a file under a new id, at once in memory and a moment later on the device. */
export function keepFile(bytes: Uint8Array<ArrayBuffer>, type: string): string {
  const id = newId();
  memory.set(id, Promise.resolve(bytes));
  writeKey(fileKey(id), new Blob([bytes], { type })).catch(() => undefined);
  return id;
}

const most = { files: 12, bytes: 300_000_000, work: 40 };
/** The files that some tool still needs, whatever their age. */
function needed({ on, work, pictures }: Desk): Set<string> {
  const ids = new Set([on, ...pictures.map(({ id }) => id)]);
  for (const { on: paper, value } of work) {
    ids.add(paper);
    // Lists of files and pictures name them by id.
    const files = (value as { files?: { id: string }[]; picture?: { id: string } } | null) ?? {};
    for (const { id } of files.files ?? []) ids.add(id);
    if (files.picture) ids.add(files.picture.id);
  }
  return ids;
}
/** Lets old files go when there are too many. The newest ones and those in use stay. */
function tidied(now: Desk): Desk {
  let [count, sum] = [0, 0];
  const kept = now.tray.filter((one) => {
    count += 1;
    sum += one.size;
    return one.id === now.on || (count <= most.files && sum <= most.bytes);
  });
  if (kept.length === now.tray.length) return now;
  const ids = new Set(kept.map(({ id }) => id));
  const work = now.work.filter(({ on }) => !on || isSample(on) || ids.has(on));
  const next = { ...now, tray: kept, work, open: now.open && (ids.has(now.open.on) || isSample(now.open.on)) ? now.open : null };
  const used = needed(next);
  const gone = now.tray.filter(({ id }) => !ids.has(id) && !used.has(id)).map(({ id }) => id);
  forgetFiles(gone);
  return next;
}
export function forgetFiles(ids: readonly string[]): void {
  if (!ids.length) return;
  for (const id of ids) memory.delete(id);
  removeKeys(ids.map(fileKey)).catch(() => undefined);
}
export const fileKeys = (now: Desk): string[] => [...new Set([...now.tray.map(({ id }) => id), ...needed(now)])].filter((id) => id && !isSample(id)).map(fileKey);

/** Puts papers into the tray, the newest first, and one of them on the desk. */
export function addPapers(papers: readonly Paper[], on?: string): void {
  setDesk((now) => tidied({ ...now, on: on ?? now.on, tray: [...papers, ...now.tray.filter(({ id }) => !papers.some((one) => one.id === id))] }));
}
export const layOnDesk = (id: string): void => setDesk((now) => (now.on === id ? now : { ...now, on: id }));
export function changePaper(id: string, change: Partial<Paper>): void {
  setDesk((now) => ({ ...now, tray: now.tray.map((one) => (one.id === id ? { ...one, ...change } : one)) }));
}
/** Takes a paper out of the tray. Its file stays until the message with Undo is gone. */
export function dropPaper(id: string): () => void {
  const before = desk;
  setDesk((now) => ({ ...now, on: now.on === id ? (now.tray.find((one) => one.id !== id)?.id ?? samples.book.id) : now.on, tray: now.tray.filter((one) => one.id !== id) }));
  const after = desk;
  return () => setDesk((now) => (now === after ? before : { ...now, on: before.on === id ? id : now.on, tray: [...now.tray, ...before.tray.filter((one) => one.id === id)].sort((a, b) => b.at - a.at) }));
}

/* What the tools were doing */

export const workOf = (now: Desk, tool: ToolSlug, on: string): unknown => now.work.find((one) => one.tool === tool && one.on === on)?.value;
/** The settings a tool had the last time, with whatever file. */
export const lastWork = (now: Desk, tool: ToolSlug): unknown => now.work.find((one) => one.tool === tool)?.value;
export function keepWork(tool: ToolSlug, on: string, value: unknown): void {
  setDesk((now) => {
    if (workOf(now, tool, on) === value) return now;
    return { ...now, work: [{ tool, on, at: Date.now(), value }, ...now.work.filter((one) => one.tool !== tool || one.on !== on)].slice(0, most.work) };
  });
  edited();
}
export const keepWide = (tool: ToolSlug, width: number): void => setDesk((now) => ({ ...now, wide: { ...now.wide, [tool]: width } }));
export function keepOpen(open: Open | null): void {
  setDesk((now) => (JSON.stringify(now.open) === JSON.stringify(open) ? now : { ...now, open }));
}

/** Takes everything off the desk and off this device. What it returns brings all of it back. */
export async function clearDesk(): Promise<() => Promise<void>> {
  const before = desk;
  const keys = fileKeys(before);
  const files = await Promise.all(keys.map(async (key): Promise<[string, Blob | undefined]> => [key, await readKey<Blob>(key).catch(() => undefined)]));
  await removeKeys(keys);
  const old = new Map(memory);
  memory.clear();
  unlocked.clear();
  restoreDesk(untouched);
  return async () => {
    await writeKeys(files.filter((entry): entry is [string, Blob] => entry[1] !== undefined));
    for (const [id, bytes] of old) memory.set(id, bytes);
    restoreDesk(before);
  };
}
