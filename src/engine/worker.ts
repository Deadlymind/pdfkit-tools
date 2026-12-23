// Runs the engine beside the page, so that nothing on the page ever stops. It gets each file once and keeps it.
import type { Window } from "./cut";
import { type Job, type Made, run } from "./jobs";
import { type Say, troubleOf } from "./say";
import type { Picture } from "./stamp";

export type Order = { file: string; bytes: Uint8Array } | { forget: string[] } | { task: number; job: Job };
export type Answer = { task: number } & ({ done: number } | { made: Made } | { trouble: Say });

const files = new Map<string, Uint8Array>();
const post = (answer: Answer, move: Transferable[] = []) => (self as unknown as Worker).postMessage(answer, move);

const canvas = (width: number, height: number) => {
  const sheet = new OffscreenCanvas(width, height);
  const brush = sheet.getContext("2d");
  if (!brush) throw new Error("This browser cannot paint here.");
  return { sheet, brush };
};
const bytesOf = async (blob: Blob) => new Uint8Array(await blob.arrayBuffer());

/** Pictures that a PDF cannot hold, such as WebP or GIF, become PNG. */
async function repaint({ bytes }: Picture): Promise<Uint8Array> {
  const picture = await createImageBitmap(new Blob([new Uint8Array(bytes)]));
  const { sheet, brush } = canvas(picture.width, picture.height);
  brush.drawImage(picture, 0, 0);
  picture.close();
  return bytesOf(await sheet.convertToBlob({ type: "image/png" }));
}
async function cutPhoto(jpeg: Uint8Array, { left, top, width, height }: Window): Promise<Uint8Array | undefined> {
  // Four colours are for printing. Painting them on a screen would change them.
  if (coloursOf(jpeg) === 4) return undefined;
  // As stored: no turning and no other colours, because the PDF does neither.
  const picture = await createImageBitmap(new Blob([new Uint8Array(jpeg)], { type: "image/jpeg" }), { imageOrientation: "none", colorSpaceConversion: "none" } as ImageBitmapOptions);
  const { sheet, brush } = canvas(width, height);
  brush.drawImage(picture, -left, -top);
  picture.close();
  return bytesOf(await sheet.convertToBlob({ type: "image/jpeg", quality: 0.94 }));
}
/** How many colours a JPEG is made of. */
function coloursOf(jpeg: Uint8Array): number {
  for (let at = 2; at + 9 < jpeg.length && jpeg[at] === 0xff; at += 2 + (jpeg[at + 2] << 8) + jpeg[at + 3]) {
    const mark = jpeg[at + 1];
    if (mark >= 0xc0 && mark <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(mark)) return jpeg[at + 9];
  }
  return 0;
}

self.onmessage = async ({ data }: MessageEvent<Order>) => {
  if ("file" in data) return void files.set(data.file, data.bytes);
  if ("forget" in data) return data.forget.forEach((id) => files.delete(id));
  const { task, job } = data;
  try {
    let last = 0;
    const made = await run(job, {
      bytes: async (id) => {
        const bytes = files.get(id);
        if (!bytes) throw new Error(`The file ${id} never came.`);
        return bytes;
      },
      ...(typeof OffscreenCanvas === "function" ? { repaint, cutPhoto } : {}),
      tell: (done) => {
        if (done < last + 0.02) return;
        last = done;
        post({ task, done });
      },
    });
    post({ task, made }, made.files.map(({ bytes }) => bytes.buffer as ArrayBuffer));
  } catch (error) {
    if (process.env.NODE_ENV !== "production") console.error(error);
    post({ task, trouble: troubleOf(error) });
  }
};
