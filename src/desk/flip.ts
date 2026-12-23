"use client";
// Lets things slide to their new place after their order has changed, instead of jumping there.
import { type RefObject, useLayoutEffect, useRef } from "react";

export const calmly = (): boolean => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

type Places = { width: number; at: Map<string, { x: number; y: number }> };
/** Follows everything with a `data-key` inside `list`. `order` says when it has changed. */
export function useFlip(list: RefObject<HTMLElement | null>, order: string): void {
  const before = useRef<Places | null>(null);
  const last = useRef(order);
  useLayoutEffect(() => {
    const box = list.current;
    if (!box) return;
    const items = [...box.querySelectorAll<HTMLElement>("[data-key]")];
    if (items.length > 400) return;
    const from = box.getBoundingClientRect();
    const at = new Map(items.map((item) => [item.dataset.key ?? "", { x: item.offsetLeft, y: item.offsetTop }]));
    const old = before.current;
    before.current = { width: from.width, at };
    if (last.current === order) return;
    last.current = order;
    // A window of another width sorts everything anew, and that is no move.
    if (!old || Math.abs(old.width - from.width) > 1 || calmly()) return;
    for (const item of items) {
      const was = old.at.get(item.dataset.key ?? "");
      const now = at.get(item.dataset.key ?? "");
      if (!was || !now || (was.x === now.x && was.y === now.y)) continue;
      item.animate([{ translate: `${was.x - now.x}px ${was.y - now.y}px` }, { translate: "0 0" }], { duration: 240, easing: "cubic-bezier(0.22, 0.8, 0.28, 1)" });
    }
  });
}
