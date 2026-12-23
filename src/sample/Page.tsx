// A page of a sample document, drawn at once and without any library.
import { memo } from "react";
import type { Sample } from "./about";
import { book, letter, paper, type Type } from "./book";
import { tones } from "./tones";

const kinds: Record<Type, string> = { H: "s-bold", h: "s-plain", T: "s-serif s-heavy", t: "s-serif", i: "s-serif s-slanted" };
const paint = (tone: number) => (tone < 0 ? "none" : tones[tone]);

export const SamplePage = memo(function SamplePage({ which, page }: { which: Sample; page: number }) {
  const things = (which === "book" ? book : letter)[page] ?? [];
  return (
    <svg viewBox={`0 0 ${paper.width} ${paper.height}`} className="sample-page" data-user-content="" aria-hidden="true">
      {things.map((thing, index) => {
        if (thing[0] === "p") return <path key={index} d={thing[1]} fill={paint(thing[2])} stroke={paint(thing[3])} strokeWidth={thing[4]} strokeDasharray={thing[5]?.join(" ")} />;
        const [, x, y, size, type, text, width, tone, angle] = thing;
        return (
          <text key={index} x={x} y={y} fontSize={size} className={kinds[type]} fill={paint(tone)} textLength={width} lengthAdjust="spacingAndGlyphs" transform={angle ? `rotate(${angle} ${x} ${y})` : undefined}>
            {text}
          </text>
        );
      })}
    </svg>
  );
});
