"use client";

import type React from "react";
import { useCallback, useRef, useState } from "react";

/** Selection of zero-based page indices with Shift+click range support. */
export function usePageSelection(pageCount: number, initial: "all" | "none" = "none") {
  const [selected, setSelected] = useState<Set<number>>(() =>
    initial === "all" ? new Set(Array.from({ length: pageCount }, (_, i) => i)) : new Set(),
  );
  const anchor = useRef<number | null>(null);

  const toggle = useCallback((index: number, event?: React.MouseEvent | React.KeyboardEvent) => {
    // Read these now: the updater below runs later, after the anchor has moved.
    const from = anchor.current;
    const shift = Boolean(event?.shiftKey);
    setSelected((prev) => {
      const next = new Set(prev);
      if (shift && from !== null) {
        const [a, b] = [from, index].sort((x, y) => x - y);
        const shouldSelect = !prev.has(index);
        for (let i = a; i <= b; i++) {
          if (shouldSelect) next.add(i);
          else next.delete(i);
        }
      } else if (next.has(index)) {
        next.delete(index);
      } else {
        next.add(index);
      }
      return next;
    });
    anchor.current = index;
  }, []);

  const selectAll = useCallback(
    () => setSelected(new Set(Array.from({ length: pageCount }, (_, i) => i))),
    [pageCount],
  );
  const clear = useCallback(() => setSelected(new Set()), []);
  const invert = useCallback(
    () =>
      setSelected((prev) => {
        const next = new Set<number>();
        for (let i = 0; i < pageCount; i++) if (!prev.has(i)) next.add(i);
        return next;
      }),
    [pageCount],
  );
  const replace = useCallback((indices: number[]) => setSelected(new Set(indices)), []);

  const sorted = [...selected].sort((a, b) => a - b);
  return { selected, sorted, toggle, selectAll, clear, invert, replace };
}
