"use client";
// Words as they will stand on a page. The four built-in typefaces of PDF know the letters of western Europe. Everything
// else is painted here and goes into the file as a picture, so that what is seen is what is saved.
import { useEffect, useState } from "react";
import { type Face, heights } from "@/engine/place";
import type { Drawn } from "@/engine/stamp";
import { canWrite, widthOf } from "@/engine/widths";
import { picture } from "@/kit";

export const looks: Record<Face, { family: string; weight: number }> = {
  helvetica: { family: 'Helvetica, Arial, "Liberation Sans", "Loadout Script", sans-serif', weight: 400 },
  "helvetica-bold": { family: 'Helvetica, Arial, "Liberation Sans", "Loadout Script", sans-serif', weight: 700 },
  times: { family: '"Times New Roman", Times, "Liberation Serif", "Loadout Script", serif', weight: 700 },
  courier: { family: '"Courier New", Courier, "Liberation Mono", "Loadout Script", monospace', weight: 700 },
};

/** Measured in sizes of the type. */
export type Line = { width: number; height: number; drawn?: Drawn; url?: string };
const painted = new Map<string, Promise<Line>>();
const nameOf = (text: string, face: Face, colour: string) => `${face} ${colour} ${text}`;

const large = 160;
async function paint(text: string, face: Face, colour: string): Promise<Line> {
  const { family, weight } = looks[face];
  const font = `${weight} ${large}px ${family}`;
  await document.fonts.load(font, text).catch(() => undefined);
  const canvas = document.createElement("canvas");
  const brush = canvas.getContext("2d");
  if (!brush) throw new Error("There is no canvas.");
  const set = () => {
    brush.font = font;
    brush.textBaseline = "alphabetic";
    brush.textAlign = "left";
    brush.direction = /[\u0590-\u08ff\ufb1d-\ufefc]/.test(text) ? "rtl" : "ltr";
    brush.fillStyle = colour;
  };
  set();
  const { actualBoundingBoxLeft: left, actualBoundingBoxRight: right, actualBoundingBoxAscent: up, actualBoundingBoxDescent: down } = brush.measureText(text);
  canvas.width = Math.max(1, Math.min(16_000, Math.ceil(left + right) + 4));
  canvas.height = Math.max(1, Math.ceil(up + down) + 4);
  set();
  brush.fillText(text, left + 2, up + 2);
  const size = { width: canvas.width / large, height: canvas.height / large };
  const blob = await picture(canvas, "image/png");
  return { ...size, drawn: { png: new Uint8Array(await blob.arrayBuffer()), ...size }, url: URL.createObjectURL(blob) };
}

export function plainLine(text: string, face: Face): Line | undefined {
  return canWrite(text) ? { width: widthOf(text, face), height: heights[face] } : undefined;
}

/** The lines for these words. Undefined as long as some of them are still being painted. */
export function useLines(texts: readonly string[], face: Face, colour: string): Map<string, Line> | undefined {
  const own = [...new Set(texts)];
  const foreign = own.filter((text) => !canWrite(text));
  const key = foreign.map((text) => nameOf(text, face, colour)).join("\n");
  const [ready, setReady] = useState<{ key: string; lines: Map<string, Line> }>({ key: "", lines: new Map() });
  useEffect(() => {
    if (!key) return;
    let wanted = true;
    void Promise.all(
      key.split("\n").map(async (name): Promise<[string, Line]> => {
        const text = name.slice(face.length + colour.length + 2);
        let line = painted.get(name);
        if (!line) {
          line = paint(text, face, colour);
          painted.set(name, line);
          if (painted.size > 1200) {
            const [old] = painted.keys();
            void painted.get(old)?.then(({ url }) => url && URL.revokeObjectURL(url), () => undefined);
            painted.delete(old);
          }
        }
        return [text, await line];
      }),
    ).then(
      (lines) => {
        if (wanted) setReady({ key, lines: new Map(lines) });
      },
      () => {
        for (const name of key.split("\n")) painted.delete(name);
        if (wanted) setReady({ key, lines: new Map() });
      },
    );
    return () => {
      wanted = false;
    };
  }, [key, face, colour]);
  if (key && ready.key !== key) return undefined;
  const lines = new Map(key ? ready.lines : []);
  for (const text of own) {
    const line = plainLine(text, face);
    if (line) lines.set(text, line);
  }
  return lines;
}
