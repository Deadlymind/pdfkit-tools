"use client";
import { Marks } from "@/desk/Sheet";

/** A page that somebody has crossed out with a thick pencil. */
export function Crossed({ look }: { look: { width: number; height: number } }) {
  const { width: w, height: h } = look;
  const by = Math.min(w, h) * 0.1;
  return (
    <Marks look={look} className="crossed">
      <path d={`M${by} ${by * 1.3}C${w * 0.35} ${h * 0.3} ${w * 0.62} ${h * 0.66} ${w - by} ${h - by}M${w - by * 1.2} ${by}C${w * 0.66} ${h * 0.34} ${w * 0.36} ${h * 0.62} ${by * 1.1} ${h - by * 1.2}`} strokeWidth={Math.min(w, h) * 0.028} />
    </Marks>
  );
}
