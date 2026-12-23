// Pictures of pages for the desk. Two are painted at a time, those on screen first, and the last ones are kept.
import { paintPage } from "./pdfjs";
import { whenGone } from "./store";

type Wish = { key: string; id: string; page: number; width: number; points: number; done: (canvas: HTMLCanvasElement) => void; failed: (error: unknown) => void; signal: AbortSignal };
const kept = new Map<string, HTMLCanvasElement>();
const waiting: Wish[] = [];
let busy = 0;
const most = { pixels: 40_000_000, atOnce: 2 };

export function keptPicture(id: string, page: number): HTMLCanvasElement | undefined {
  const key = `${id} ${page}`;
  const found = kept.get(key);
  if (found) {
    kept.delete(key);
    kept.set(key, found);
  }
  return found;
}
function keep(key: string, canvas: HTMLCanvasElement): void {
  const old = kept.get(key);
  if (old && old !== canvas) old.width = 0;
  kept.delete(key);
  kept.set(key, canvas);
  let sum = 0;
  for (const [name, one] of [...kept].reverse()) {
    sum += one.width * one.height;
    if (sum <= most.pixels || name === key) continue;
    kept.delete(name);
    one.width = 0;
  }
}
whenGone((id) => {
  for (const [key, canvas] of kept) {
    if (!key.startsWith(`${id} `)) continue;
    kept.delete(key);
    canvas.width = 0;
  }
});

async function work(): Promise<void> {
  if (busy >= most.atOnce) return;
  const wish = waiting.shift();
  if (!wish) return;
  if (wish.signal.aborted) return work();
  busy += 1;
  try {
    const { canvas } = await paintPage(wish.id, wish.page, { scale: wish.width / wish.points, signal: wish.signal });
    keep(wish.key, canvas);
    wish.done(canvas);
  } catch (error) {
    wish.failed(error);
  } finally {
    busy -= 1;
    void work();
  }
}

/** Paints a page `width` pixels wide. `points` is its width on paper. */
export function thumb(id: string, page: number, width: number, points: number, signal: AbortSignal): Promise<HTMLCanvasElement> {
  return new Promise((done, failed) => {
    waiting.push({ key: `${id} ${page}`, id, page, width, points, done, failed, signal });
    void work();
  });
}
