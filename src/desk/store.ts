// The one desk of this page and the files on it. All pages of the site share it, so that a file goes from tool to tool
// without being opened again. The desk is kept with the draft of the kit, the files themselves one by one under their
// ids: as long as the desk or the list of a tool names them.
import { useSyncExternalStore } from "react";
import { Trouble } from "@/engine/say";
import { asideOf, earlyOf, edited, readKey, removeKeys, writeKey, writeKeys } from "@/kit";
import type { Sample } from "@/sample/about";
import type { ToolSlug } from "@/tools/list";
import { type Desk, filesOn, laid, type Look, type Named, type Open, type Paper, samples, untouched, withAgain, without, withPapers, withWork } from "./desk";

export const deskName = "desk";

let desk = untouched;
/** False until the stored desk has been read. */
let ready = false;
/** Goes up when a stored desk takes the place of this one: every tool then starts from what it finds there. */
let round = 0;
/** True once this browser did not take a file. */
let refuses = false;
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
export const useRefuses = (): boolean => useSyncExternalStore(listen, () => refuses, () => false);
export function restoreDesk(kept: Desk): void {
  round += 1;
  // The untouched desk itself, and not a copy of it: that is how the keeper knows that there is nothing to keep.
  setDesk(() => (kept === untouched ? untouched : { ...untouched, ...kept }));
}
function setDesk(change: (now: Desk) => Desk): void {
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

/* The files themselves */

type Bytes = Uint8Array<ArrayBuffer>;
const prefix = "desk.file.";
const fileKey = (id: string) => prefix + id;
const memory = new Map<string, Promise<Bytes>>();
/** Files that are only here so far. They are still being written, or this browser does not take them. */
const unwritten = new Set<string>();
/** Makes the sample files. Set by work.ts, which knows the worker. */
let makeSample: (which: Sample) => Promise<Bytes> = () => Promise.reject(new Error("There is no engine yet."));
export const setSampleMaker = (make: typeof makeSample): void => {
  makeSample = make;
};

export function bytesOf(id: string): Promise<Bytes> {
  let found = memory.get(id);
  if (!found) {
    found = (async () => {
      if (id === samples.book.id || id === samples.letter.id) return makeSample(id === samples.book.id ? "book" : "letter");
      if (id.startsWith("/samples/")) return new Uint8Array(await (await fetch(`${id}?look=new`, { credentials: "omit" })).arrayBuffer());
      const blob = await readKey<Blob>(fileKey(id));
      if (blob) return new Uint8Array(await blob.arrayBuffer());
      const name = filesOn(desk).find((one) => one.id === id)?.name;
      throw name ? new Trouble("“{name}” is no longer on this device. Open it again.", { name }) : new Error("Nothing names this file any more.");
    })();
    memory.set(id, found);
    found.catch(() => memory.delete(id));
  }
  return found;
}

/** Ids begin with the moment they were made, so that a file which was left behind tells its age. */
export const newId = (): string => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
const ageOf = (id: string): number => Date.now() - Number.parseInt(id, 36);

function write(id: string, bytes: Bytes): void {
  unwritten.add(id);
  writeKey(fileKey(id), new Blob([bytes])).then(
    () => unwritten.delete(id),
    () => {
      refuses = true;
      tell();
    },
  );
}
/** Keeps a file under a new id, at once in memory and a moment later on the device. */
export function keepFile(bytes: Bytes): string {
  const id = newId();
  memory.set(id, Promise.resolve(bytes));
  write(id, bytes);
  return id;
}

/* Files go when nothing names them any more */

const followers = new Set<(id: string) => void>();
/** Tells when a file has gone, so that what was made from it goes as well. */
export const whenGone = (hear: (id: string) => void): void => void followers.add(hear);
export function forgetFiles(ids: readonly string[]): void {
  if (!ids.length) return;
  for (const id of ids) {
    memory.delete(id);
    unwritten.delete(id);
    for (const hear of followers) hear(id);
  }
  removeKeys(ids.map(fileKey)).catch(() => undefined);
}
/** Takes a file off this device. What it returns puts it back. */
function takeAway(id: string): () => void {
  const bytes = bytesOf(id);
  let back = false;
  const go = () => {
    if (!back) forgetFiles([id]);
  };
  bytes.then(go, go);
  return () => {
    back = true;
    memory.set(id, bytes);
    bytes.then(
      (file) => write(id, file),
      () => memory.delete(id),
    );
  };
}

/** Files that may be needed as long as this page is open: a tool has them in its list, or had them there and can bring them back with Undo. */
const held = new Set<string>();
export function holdFiles(files: readonly Named[]): void {
  for (const { id } of files) held.add(id);
}
/** What every desk on this device names: this one, and the one of another tab that the next visits offer. */
async function namedAnywhere(): Promise<Set<string>> {
  const kept = await Promise.all([deskName, asideOf(deskName), earlyOf(deskName)].map((key) => readKey<{ value?: Desk }>(key)));
  return new Set([desk, ...kept.map((one) => one?.value)].flatMap((one) => (one ? filesOn(one).map(({ id }) => id) : [])));
}
/** By then the desk has been written down. */
const later = 6_000;
/** A page closes, and its way back with it. The files that no desk names any more go. */
export function putAway(): void {
  const ids = [...held];
  held.clear();
  if (!ids.length) return;
  setTimeout(() => {
    void namedAnywhere().then(
      (named) => forgetFiles(ids.filter((id) => !named.has(id) && !held.has(id))),
      () => undefined,
    );
  }, later);
}

/** The names of everything that the kit has stored for this site. */
function keysOnDevice(): Promise<string[]> {
  return new Promise((done) => {
    const ask = indexedDB.open("loadout");
    // Nothing is stored yet. The database is not made here, because the kit gives it a table.
    ask.onupgradeneeded = () => ask.transaction?.abort();
    ask.onerror = () => done([]);
    ask.onsuccess = () => {
      const base = ask.result;
      const keys = base.transaction("drafts").objectStore("drafts").getAllKeys();
      keys.onsuccess = () => done(keys.result.map(String));
      keys.onerror = () => done([]);
      base.close();
    };
  });
}
const longAgo = 3_600_000;
/** Files that a page has left behind, because it was closed before it could put them away. Another tab may just be opening the young ones. */
export async function sweep(): Promise<void> {
  const ids = (await keysOnDevice()).filter((key) => key.startsWith(prefix)).map((key) => key.slice(prefix.length));
  const old = ids.filter((id) => ageOf(id) > longAgo);
  if (!old.length) return;
  const named = await namedAnywhere();
  forgetFiles(old.filter((id) => !named.has(id) && !held.has(id)));
}

/* The papers */

/** Puts papers into the tray, the newest first, and one of them on the desk. */
export function addPapers(papers: readonly Paper[], on?: string): void {
  const all = [...papers, ...desk.tray];
  setDesk((now) => withPapers(now, papers, on));
  // Too many, so the oldest are off the desk. Their files wait a little, because a list may be about to name them.
  const here = new Set(desk.tray.map(({ id }) => id));
  for (const { id } of all) {
    if (here.has(id)) continue;
    held.add(id);
    if (!unwritten.has(id)) memory.delete(id);
  }
}
export const layOnDesk = (id: string): void => setDesk((now) => laid(now, id));
/** Takes a paper off the desk, and off this device every file that nothing else needs. What it returns brings all of it back. */
export function dropPaper(id: string): () => void {
  const before = desk;
  setDesk((now) => without(now, (one) => one.id === id));
  const after = desk;
  const named = new Set(filesOn(after).map((one) => one.id));
  const files = filesOn(before)
    .filter((one) => !named.has(one.id) && !held.has(one.id))
    .map((one) => takeAway(one.id));
  return () => {
    for (const putBack of files) putBack();
    setDesk((now) => (now === after ? before : withAgain(now, before, id)));
  };
}

/* What the tools were doing */

export function keepWork(tool: ToolSlug, on: string, value: unknown): void {
  setDesk((now) => withWork(now, tool, on, value));
  edited();
}
export const keepWide = (tool: ToolSlug, width: number): void => setDesk((now) => ({ ...now, wide: { ...now.wide, [tool]: width } }));
export function keepOpen(open: Open | null): void {
  setDesk((now) => (JSON.stringify(now.open) === JSON.stringify(open) ? now : { ...now, open }));
}

/** Takes everything off the desk and off this device, also what was left behind. What it returns brings all of it back. */
export async function clearDesk(): Promise<() => Promise<void>> {
  const before = desk;
  const keys = (await keysOnDevice()).filter((key) => key === deskName || key === asideOf(deskName) || key === earlyOf(deskName) || key.startsWith(prefix));
  const kept = await Promise.all(keys.map(async (key) => [key, await readKey(key).catch(() => undefined)] as const));
  await removeKeys(keys);
  const files = new Map(memory);
  for (const id of files.keys()) for (const hear of followers) hear(id);
  memory.clear();
  unlocked.clear();
  held.clear();
  restoreDesk(untouched);
  return async () => {
    for (const [id, bytes] of files) memory.set(id, bytes);
    restoreDesk(before);
    await writeKeys(kept.filter(([, value]) => value !== undefined));
  };
}
