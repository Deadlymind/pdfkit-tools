"use client";
// Works out what a tool would save, in the background, so that its real size stands there before anybody saves it.
import { useCallback, useEffect, useRef, useState } from "react";
import type { Job, Made } from "@/engine/jobs";
import { type Say, Trouble, troubleOf } from "@/engine/say";
import type { Picture } from "@/engine/stamp";
import { deskNow, paperOf } from "@/desk/store";
import { isStopped, type JobOptions, runJob } from "@/desk/work";
import { picture as packed } from "@/kit";

type CropOrder = Extract<Job, { do: "crop" }>;
/** Pages that cannot be cut piece by piece are painted: only what is inside the frame, as sharp as print. */
async function paintInside({ file, look }: CropOrder, pages: readonly number[]): Promise<Record<number, Picture>> {
  const { paintPage } = await import("@/desk/pdfjs");
  const heights = paperOf(deskNow(), file)?.pages ?? [];
  const painted: Record<number, Picture> = {};
  for (const page of pages) {
    const frame = look.frames[page];
    const sheet = heights[page];
    if (!frame || !sheet) continue;
    const part = { x: frame.x, y: sheet.height - frame.y - frame.height, width: frame.width, height: frame.height };
    const { canvas, turn } = await paintPage(file, page, { scale: 300 / 72, part, notes: false });
    // The page is painted as people see it. In the file it may lie on its side.
    const upright = document.createElement("canvas");
    [upright.width, upright.height] = turn % 180 ? [canvas.height, canvas.width] : [canvas.width, canvas.height];
    const brush = upright.getContext("2d");
    if (!brush) throw new Trouble("Your browser could not prepare the image.");
    brush.translate(upright.width / 2, upright.height / 2);
    brush.rotate((-turn * Math.PI) / 180);
    brush.drawImage(canvas, -canvas.width / 2, -canvas.height / 2);
    canvas.width = 0;
    const blob = await packed(upright, "image/png").catch(() => {
      throw new Trouble("Your browser could not prepare the image.");
    });
    upright.width = 0;
    painted[page] = { name: "page.png", kind: "png", bytes: new Uint8Array(await blob.arrayBuffer()) };
  }
  return painted;
}

/** Runs a job to its end, also the part of it that only the page can do. */
export async function makeJob(job: Job, options?: JobOptions): Promise<Made> {
  const made = await runJob(job, options);
  if (job.do !== "crop" || !made.unsure?.length) return made;
  const painted = await paintInside(job, made.unsure);
  const again = await runJob({ ...job, look: { ...job.look, painted } }, options);
  return { ...again, unsure: made.unsure };
}

export type Result = {
  /** What the job as it stands now has made, once it is there. */
  made?: Made;
  /** Bytes of all files together. */
  size?: number;
  busy: boolean;
  /** From 0 to 1. */
  done: number;
  trouble?: Say;
  /** Waits for the files, for somebody who wants them now. */
  get: () => Promise<Made>;
  cancel: () => void;
};
type State = { key: string; busy: boolean; done: number; made?: Made; trouble?: Say };
const idle: State = { key: "", busy: false, done: 0 };

/** Two jobs with the same name make the same file. Pictures in a job belong to its words, so their size says enough. */
const nameOf = (job: Job | null): string => (job ? JSON.stringify(job, (_, value: unknown) => (value instanceof Uint8Array ? value.length : value)) : "");
export const sizeOf = (made: Made): number => made.files.reduce((sum, { bytes }) => sum + bytes.length, 0);

/** `eager` works the result out as soon as nothing has changed for a moment. `soon` says that a part of the job is still being prepared, and whoever wants the file waits for it. */
export function useResult(job: Job | null, eager: boolean, soon = false): Result {
  return useMaking(nameOf(job), (options) => (job ? makeJob(job, options) : nothing()), eager, soon);
}
const nothing = (): Promise<never> => Promise.reject(new Trouble("There is nothing to save yet."));

/** The same for files that something else makes than the engine. `key` stands for everything that goes into them, and is empty when there is nothing to make. */
export function useMaking(key: string, make: (options: JobOptions) => Promise<Made>, eager: boolean, soon = false): Result {
  const now = useRef({ make, key, soon });
  const waiting = useRef<(() => void)[]>([]);
  const latest = useRef<{ key: string; made: Promise<Made>; stop: AbortController } | null>(null);
  const [state, setState] = useState<State>(idle);
  useEffect(() => {
    now.current = { make, key, soon };
    if (!soon) for (const go of waiting.current.splice(0)) go();
  });

  const get = useCallback(async (): Promise<Made> => {
    while (now.current.soon) await new Promise<void>((go) => waiting.current.push(go));
    const { make: maker, key: name } = now.current;
    if (!name) return nothing();
    const old = latest.current;
    if (old?.key === name) return old.made;
    old?.stop.abort();
    const stop = new AbortController();
    const change = (next: (before: State) => State) => setState((before) => (before.key === name ? next(before) : before));
    setState({ key: name, busy: true, done: 0 });
    const made = maker({ signal: stop.signal, tell: (done) => change((before) => ({ ...before, done })) });
    const entry = { key: name, made, stop };
    latest.current = entry;
    made.then(
      (files) => change(() => ({ key: name, busy: false, done: 1, made: files })),
      (error) => {
        if (latest.current === entry) latest.current = null;
        change(() => (isStopped(error) ? idle : { key: name, busy: false, done: 0, trouble: troubleOf(error) }));
      },
    );
    return made;
  }, []);
  const cancel = useCallback(() => latest.current?.stop.abort(), []);

  useEffect(() => {
    if (!key || !eager) return;
    const timer = setTimeout(() => void get().catch(() => undefined), 450);
    return () => clearTimeout(timer);
  }, [key, eager, get]);
  // What was asked for a moment ago is no longer wanted when the tool closes.
  useEffect(() => cancel, [cancel]);

  const current = state.key === key ? state : idle;
  return { made: current.made, size: current.made && sizeOf(current.made), busy: current.busy, done: current.done, trouble: current.trouble, get, cancel };
}
