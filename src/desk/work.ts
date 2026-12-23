// The page's side of the engine. Jobs go to the worker one after the other, each file is handed over once,
// and a job that nobody waits for any more is stopped.
import { filesOf } from "@/engine/before";
import type { Job, Made } from "@/engine/jobs";
import { Trouble } from "@/engine/say";
import type { Answer, Order } from "@/engine/worker";
import { bytesOf, setSampleMaker } from "./store";

type File = readonly [id: string, bytes: Uint8Array];
type Task = { id: number; job: Job; files: File[]; tell?: (done: number) => void; done: (made: Made) => void; failed: (error: unknown) => void };
export type JobOptions = { tell?: (done: number) => void; signal?: AbortSignal; /** Before everything that still waits. */ soon?: boolean };

let worker: Worker | null = null;
let given = new Set<string>();
let queue: Task[] = [];
let running: Task | null = null;
let count = 0;

const stopped = () => new DOMException("Nobody waits for this any more.", "AbortError");
export const isStopped = (error: unknown): boolean => (error as Error | undefined)?.name === "AbortError";

function start(): Worker {
  const next = new Worker(new URL("../engine/worker.ts", import.meta.url), { type: "module" });
  given = new Set();
  next.onmessage = ({ data }: MessageEvent<Answer>) => {
    const task = running;
    if (data.task !== task?.id) return;
    if ("done" in data) return task.tell?.(data.done);
    running = null;
    if ("made" in data) task.done(data.made);
    else task.failed(new Trouble(data.trouble.text, data.trouble.values));
    advance();
  };
  // The worker itself could not be loaded, or it broke down.
  next.onerror = (event) => {
    event.preventDefault();
    drop(new Trouble("Something went wrong while working on this file. Reload the page and try again."));
  };
  return next;
}
/** Ends the worker together with the job it is busy with. */
function drop(why: unknown): void {
  worker?.terminate();
  worker = null;
  const task = running;
  running = null;
  task?.failed(why);
  advance();
}
function advance(): void {
  const task = running ? undefined : queue.shift();
  if (!task) return;
  running = task;
  worker ??= start();
  for (const [file, bytes] of task.files) {
    if (given.has(file)) continue;
    given.add(file);
    worker.postMessage({ file, bytes } satisfies Order);
  }
  worker.postMessage({ task: task.id, job: task.job } satisfies Order);
}

export async function runJob(job: Job, { tell, signal, soon }: JobOptions = {}): Promise<Made> {
  const files = await Promise.all([...new Set(filesOf(job))].map(async (id): Promise<File> => [id, await bytesOf(id)]));
  if (signal?.aborted) throw stopped();
  return new Promise<Made>((done, failed) => {
    count += 1;
    const task: Task = { id: count, job, files, tell, done, failed };
    const stop = () => {
      if (running === task) return drop(stopped());
      queue = queue.filter((one) => one !== task);
      failed(stopped());
    };
    signal?.addEventListener("abort", stop, { once: true });
    if (soon) queue.unshift(task);
    else queue.push(task);
    advance();
  });
}

/** The engine lets go of files that are no longer needed. */
export function letGo(ids: readonly string[]): void {
  for (const id of ids) given.delete(id);
  worker?.postMessage({ forget: [...ids] } satisfies Order);
}

setSampleMaker(async (which) => (await runJob({ do: "sample", which }, { soon: true })).files[0].bytes as Uint8Array<ArrayBuffer>);
