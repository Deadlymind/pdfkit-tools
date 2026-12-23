"use client";
// What a tool is doing with a paper: its settings and marks, with undo, kept for the next visit.
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { paperFrom } from "@/desk/open";
import { type Desk, filesIn, isSample, lastWork, type Paper, workOf } from "@/desk/desk";
import { addPapers, deskNow, dropPaper, holdFiles, keepWork, layOnDesk, newId, onDesk, putAway } from "@/desk/store";
import { type Say, said, told, troubleOf } from "@/engine/say";
import { plural, t } from "@/i18n";
import { type History, toast, useHistory } from "@/kit";
import { pathOf, type ToolSlug } from "@/tools/list";

/**
 * `fresh` makes the first state for a paper, from what the tool was set to the last time. `desk` has to be the one that
 * the page was drawn with: during the first drawing that is always the untouched one.
 */
export function useWork<S extends object>(tool: ToolSlug, on: string, desk: Desk, fresh: (last: S | undefined) => S): History<S> & { touched: boolean } {
  const [first] = useState(() => (workOf(desk, tool, on) as S | undefined) ?? fresh(lastWork(desk, tool) as S | undefined));
  const history = useHistory<S>(first);
  const { value } = history;
  const kept = useRef(first);
  useEffect(() => {
    // Undo brings back what is in the list now, so its files stay as long as the way back.
    holdFiles(filesIn(value));
    if (kept.current === value) return;
    kept.current = value;
    keepWork(tool, on, value);
  }, [tool, on, value]);
  useEffect(() => putAway, []);
  return { ...history, touched: value !== first };
}

/** True once somebody has begun to do something here. Until then nothing heavy is loaded. */
export function useBegun(at: Paper): boolean {
  const [begun, setBegun] = useState(false);
  useEffect(() => {
    let later: ReturnType<typeof setTimeout> | undefined;
    const begin = (event: Event) => {
      if (!(event.target instanceof Element) || !event.target.closest("[data-bench]")) return;
      // Not at once: drawing the page while an event is on its way to its field puts the old text back into the field.
      // Words that come without a key are lost then: spoken ones, or those that a password manager fills in.
      later ??= setTimeout(() => setBegun(true));
    };
    for (const act of ["pointerdown", "keydown", "input"]) window.addEventListener(act, begin, { capture: true });
    return () => {
      clearTimeout(later);
      for (const act of ["pointerdown", "keydown", "input"]) window.removeEventListener(act, begin, { capture: true });
    };
  }, []);
  return begun || !at.sample;
}

/** Says which file could not be opened, and how many more. `alone` is false when another message says what was opened. */
export function tellAll(bad: readonly Say[], alone = true): void {
  if (bad.length) toast.error(said(bad[0]), { id: alone ? "open" : "not-open", description: bad.length > 1 ? plural(bad.length - 1, "{count} more file could not be opened either.", "{count} more files could not be opened either.") : undefined });
}

/** Opens PDFs and lays the first one on the desk. The one before goes into the tray, and Undo brings it back. */
export async function layDown(files: readonly File[], note?: string): Promise<void> {
  const { openAll } = await import("@/desk/open");
  const before = deskNow().on;
  if (files.length) toast(t("Opening {name}…", { name: told(files[0].name) }), { id: "open", duration: Number.POSITIVE_INFINITY });
  const { good, bad } = await openAll(files, paperFrom);
  tellAll(bad, !good.length);
  const [first] = good;
  if (!first) return;
  const group = newId();
  addPapers(good.length > 1 ? good.map((one, place) => ({ ...one, group, place })) : good, first.id);
  toast.success(t("“{name}” is on the desk", { name: told(first.name) }), {
    id: "open",
    description: good.length > 1 ? t("The other files wait in the list beside its name.") : note,
    action: {
      label: t("Undo"),
      onClick: () => {
        for (const { id } of good) dropPaper(id);
        layOnDesk(before);
      },
    },
  });
}

/** Puts pictures into the list of the tool that makes a PDF from them. Returns how many could be opened. */
export async function layPictures(files: readonly File[]): Promise<number> {
  const { openAll, pictureFrom } = await import("@/desk/open");
  const { good, bad } = await openAll(files, pictureFrom);
  tellAll(bad);
  if (!good.length) return 0;
  const before = lastWork(deskNow(), "jpg-to-pdf") as { files?: { id: string }[] } | undefined;
  const own = before?.files?.filter(({ id }) => !isSample(id)) ?? [];
  keepWork("jpg-to-pdf", "", { paper: "a4", way: "auto", margin: "small", name: "", ...before, files: [...own, ...good.map((one) => ({ ...one, key: newId() }))] });
  return good.length;
}

/** Keeps a finished PDF on the desk, so that the next tool can go on with it. */
export async function keepMade(bytes: Uint8Array, name: string, tool: ToolSlug): Promise<Paper> {
  const file = new File([new Uint8Array(bytes)], name, { type: "application/pdf" });
  const paper = { ...(await paperFrom(file)), made: tool };
  addPapers([paper], paper.id);
  return paper;
}

/** Takes the finished PDF along to another tool. */
export function useCarry(tool: ToolSlug): (make: () => Promise<{ bytes: Uint8Array; name: string }>, to: ToolSlug) => Promise<void> {
  const router = useRouter();
  return useCallback(
    async (make, to) => {
      const before = onDesk(deskNow());
      try {
        const { bytes, name } = await make();
        const paper = await keepMade(bytes, name, tool);
        router.push(pathOf(to));
        toast.success(t("“{name}” is on the desk", { name: told(name) }), {
          id: "open",
          action: {
            label: t("Undo"),
            onClick: () => {
              dropPaper(paper.id);
              layOnDesk(before.id);
            },
          },
        });
      } catch (error) {
        toast.error(said(troubleOf(error)));
      }
    },
    [router, tool],
  );
}
