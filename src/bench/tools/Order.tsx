"use client";
import { Marks } from "@/desk/Sheet";
import type { Look } from "@/desk/store";
import type { PageText } from "@/engine/texts";

/** The order in which a page is read, drawn on it: a number on each block and a line from one to the next. */
export function Order({ look, page, texts, lit, at }: { look: Look; page?: PageText; texts?: string[]; lit?: string | null; at: number }) {
  if (!page) return null;
  const used = page.blocks.flatMap((block, index) => (texts?.[index] ? [{ ...block, index }] : []));
  const size = Math.min(look.width, look.height) * 0.036;
  const spots = used.map(({ left, top }) => ({ x: Math.max(size, left - size * 0.6), y: top + size * 0.7 }));
  return (
    <Marks look={look} className="order">
      {used.map(({ left, top, right, bottom, index }) => (
        <rect key={index} className={lit === `${at} ${index}` ? "lit" : undefined} x={left - 3} y={top - 2} width={right - left + 6} height={bottom - top + 5} />
      ))}
      <polyline points={spots.map(({ x, y }) => `${x},${y}`).join(" ")} />
      {used.map(({ index }, place) => (
        <g key={index} transform={`translate(${spots[place].x} ${spots[place].y})`}>
          <circle r={size} />
          <text y={size * 0.42} fontSize={size * 1.2} textAnchor="middle">
            {index + 1}
          </text>
        </g>
      ))}
    </Marks>
  );
}
