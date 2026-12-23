"use client";
// Moving things on the desk to another place: with the mouse, with a finger after a moment of holding, and
// with the keyboard. The list only changes when they are put down.
import { type KeyboardEvent, type PointerEvent, type RefObject, useCallback, useEffect, useRef, useState } from "react";

export type Drag = {
  /** What is on the move, in its order in the list. */
  keys: string[];
  /** Its place among the others that stay. */
  to: number;
  by: "pointer" | "keyboard";
};
/** Where the line goes that shows the new place, inside the list. */
export type Gap = { x: number; y: number; width?: number; height?: number };
type Place = { key: string; left: number; right: number; top: number; bottom: number };

type Options = {
  list: RefObject<HTMLElement | null>;
  keys: readonly string[];
  /** All that moves together with this one. */
  group?: (key: string) => string[];
  /** Things below each other, as wide as the list. */
  down?: boolean;
  onMove: (keys: string[], to: number) => void;
};
export type Sort = {
  drag: Drag | null;
  gap: Gap | null;
  /** The thing that follows the pointer. */
  ghost: RefObject<HTMLDivElement | null>;
  onPointerDown: (event: PointerEvent<HTMLElement>) => void;
  onKeyDown: (event: KeyboardEvent<HTMLElement>) => void;
  /** True right after something was dragged, for the click that follows. */
  dragged: () => boolean;
  cancel: () => void;
  /** How the last move with the keyboard ended, for readers of the screen. */
  ended: { moved: boolean; to: number } | null;
};

const alone = (key: string) => [key];
/** How many of the others stand before the first one that moves. */
export const placeAmong = (keys: readonly string[], moving: readonly string[]): number => keys.slice(0, keys.indexOf(moving[0])).filter((one) => !moving.includes(one)).length;
const isRight = () => document.documentElement.dir === "rtl";

export function useSort({ list, keys, group = alone, down = false, onMove }: Options): Sort {
  const [drag, setDrag] = useState<Drag | null>(null);
  const [ended, setEnded] = useState<Sort["ended"]>(null);
  const [gap, setGap] = useState<Gap | null>(null);
  const ghost = useRef<HTMLDivElement>(null);
  const now = useRef({ keys, group, onMove, drag });
  const late = useRef(0);
  const end = useRef<(() => void) | null>(null);
  useEffect(() => {
    now.current = { keys, group, onMove, drag };
  });
  useEffect(() => () => end.current?.(), []);

  const places = useCallback((): Place[] => {
    const box = list.current;
    if (!box) return [];
    const from = box.getBoundingClientRect();
    const items = [...box.querySelectorAll<HTMLElement>("[data-key]")];
    // Room around a thing that only its shadow needs.
    const air = items[0] ? Number.parseFloat(getComputedStyle(items[0]).getPropertyValue("--air")) || 0 : 0;
    return items.map((item) => {
      const { left, right, top, bottom } = item.getBoundingClientRect();
      return { key: item.dataset.key ?? "", left: left - from.left + air, right: right - from.left - air, top: top - from.top + air, bottom: bottom - from.top - air };
    });
  }, [list]);

  /** Shows the line before the thing that would come after the moved ones. */
  const show = useCallback((moving: readonly string[], to: number, all: readonly Place[]) => {
    const rest = all.filter(({ key }) => !moving.includes(key));
    const [next, last] = [rest[to], rest[to - 1]];
    const right = isRight();
    // At the end of a row the line stands behind the last one and not in front of the first of the next row.
    const one = next && (!last || Math.abs(last.top - next.top) < 4) ? next : (last ?? next);
    if (!one) return setGap(null);
    if (down) return setGap({ x: 0, y: next ? next.top - 9 : one.bottom + 9, width: one.right - one.left });
    const before = one === next;
    setGap({ x: before !== right ? one.left - 12 : one.right + 12, y: one.top, height: one.bottom - one.top });
  }, [down]);

  const begin = useCallback(
    (key: string, startX: number, startY: number, touch: boolean) => {
      const moving = now.current.keys.filter((one) => now.current.group(key).includes(one));
      const all = places();
      let to = placeAmong(now.current.keys, moving);
      setDrag({ keys: moving, to, by: "pointer" });
      let [x, y] = [startX, startY];
      const put = () => {
        if (ghost.current) ghost.current.style.translate = `${x}px ${y}px`;
        const box = list.current?.getBoundingClientRect();
        if (!box) return;
        const [px, py] = [x - box.left, y - box.top];
        const rest = all.filter((one) => !moving.includes(one.key));
        if (!rest.length) return;
        // The nearest row first, then the place in it.
        const far = (one: Place) => Math.max(one.top - py, py - one.bottom, 0);
        const near = Math.min(...rest.map(far));
        const row = rest.filter((one) => far(one) <= near + 0.5);
        const right = isRight();
        const after = row.filter((one) => (right ? (one.left + one.right) / 2 > px : (one.left + one.right) / 2 < px));
        const next = down ? rest.filter((one) => (one.top + one.bottom) / 2 < py).length : rest.indexOf(row[0]) + after.length;
        if (next !== to) {
          to = next;
          setDrag((old) => old && { ...old, to: next });
        }
        show(moving, next, all);
      };
      // Near the edge of the window the page moves along.
      let frame = 0;
      const roll = () => {
        const edge = 80;
        const step = y < edge + 60 ? (y - edge - 60) / 6 : y > window.innerHeight - edge ? (y - window.innerHeight + edge) / 6 : 0;
        if (step) {
          const was = window.scrollY;
          window.scrollBy({ top: Math.max(-22, Math.min(22, step)), behavior: "instant" });
          if (window.scrollY !== was) put();
        }
        frame = requestAnimationFrame(roll);
      };
      const move = (event: globalThis.PointerEvent) => {
        [x, y] = [event.clientX, event.clientY];
        put();
      };
      const still = (event: TouchEvent) => event.preventDefault();
      const stop = (done: boolean) => {
        cancelAnimationFrame(frame);
        window.removeEventListener("pointermove", move);
        window.removeEventListener("pointerup", up);
        window.removeEventListener("pointercancel", lost);
        window.removeEventListener("touchmove", still);
        window.removeEventListener("keydown", escape, true);
        document.documentElement.removeAttribute("data-dragging");
        end.current = null;
        late.current = performance.now();
        setDrag(null);
        setGap(null);
        if (done) now.current.onMove(moving, to);
      };
      const up = () => stop(true);
      const lost = () => stop(false);
      const escape = (event: globalThis.KeyboardEvent) => {
        if (event.key !== "Escape") return;
        event.preventDefault();
        event.stopPropagation();
        stop(false);
      };
      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", up);
      window.addEventListener("pointercancel", lost);
      if (touch) window.addEventListener("touchmove", still, { passive: false });
      window.addEventListener("keydown", escape, true);
      document.documentElement.setAttribute("data-dragging", "");
      end.current = lost;
      requestAnimationFrame(put);
      frame = requestAnimationFrame(roll);
    },
    [down, list, places, show],
  );

  const onPointerDown = useCallback(
    (event: PointerEvent<HTMLElement>) => {
      const from = event.target instanceof Element ? event.target : null;
      const item = from?.closest<HTMLElement>("[data-key]");
      if (!item || event.button !== 0 || !event.isPrimary || from?.closest("[data-still], input, a, select")) return;
      const key = item.dataset.key ?? "";
      const { clientX, clientY, pointerType } = event;
      const touch = pointerType === "touch";
      let timer = 0;
      const clear = () => {
        window.clearTimeout(timer);
        window.removeEventListener("pointermove", watch);
        window.removeEventListener("pointerup", clear);
        window.removeEventListener("pointercancel", clear);
      };
      const watch = (one: globalThis.PointerEvent) => {
        const way = Math.hypot(one.clientX - clientX, one.clientY - clientY);
        // A finger that moves at once wants to scroll. A mouse that moves wants to drag.
        if (touch ? way > 9 : way > 5) {
          clear();
          if (!touch) begin(key, one.clientX, one.clientY, false);
        }
      };
      window.addEventListener("pointermove", watch);
      window.addEventListener("pointerup", clear);
      window.addEventListener("pointercancel", clear);
      if (touch)
        timer = window.setTimeout(() => {
          clear();
          navigator.vibrate?.(12);
          begin(key, clientX, clientY, true);
        }, 320);
    },
    [begin],
  );

  /** How many stand next to each other, for the keys that go up and down. */
  const across = useCallback(() => {
    const all = places();
    return Math.max(1, all.filter((one) => Math.abs(one.top - (all[0]?.top ?? 0)) < 4).length);
  }, [places]);

  const onKeyDown = useCallback(
    (event: KeyboardEvent<HTMLElement>) => {
      const item = event.target instanceof Element ? event.target.closest<HTMLElement>("[data-key]") : null;
      const grip = event.target instanceof Element && event.target.closest("[data-grip]");
      const { drag: held, keys: all } = now.current;
      if (held?.by === "keyboard") {
        const rest = all.length - held.keys.length;
        const forward = isRight() ? "ArrowLeft" : "ArrowRight";
        const back = isRight() ? "ArrowRight" : "ArrowLeft";
        const steps: Record<string, number> = { [forward]: 1, [back]: -1, ArrowDown: across(), ArrowUp: -across(), Home: -rest, End: rest };
        if (event.key in steps) {
          event.preventDefault();
          event.stopPropagation();
          const to = Math.min(rest, Math.max(0, held.to + steps[event.key]));
          setDrag({ ...held, to });
          const seen = places();
          show(held.keys, to, seen);
          return;
        }
        if (event.key === " " || event.key === "Enter" || event.key === "Escape" || event.key === "Tab") {
          event.preventDefault();
          event.stopPropagation();
          setDrag(null);
          setGap(null);
          const done = event.key === " " || event.key === "Enter";
          setEnded({ moved: done, to: held.to });
          if (done) now.current.onMove(held.keys, held.to);
        }
        return;
      }
      if (!item || !grip || event.key !== " " || event.ctrlKey || event.metaKey || event.shiftKey) return;
      event.preventDefault();
      const key = item.dataset.key ?? "";
      const moving = all.filter((one) => now.current.group(key).includes(one));
      const to = placeAmong(all, moving);
      setDrag({ keys: moving, to, by: "keyboard" });
      show(moving, to, places());
    },
    [across, places, show],
  );
  const cancel = useCallback(() => {
    end.current?.();
    setDrag(null);
    setGap(null);
  }, []);
  const dragged = useCallback(() => performance.now() - late.current < 80, []);
  return { drag, gap, ghost, onPointerDown, onKeyDown, dragged, cancel, ended };
}

/** The list after these have moved to their new place among the others. */
export function movedTo<T>(list: readonly T[], keyOf: (one: T) => string, keys: readonly string[], to: number): T[] {
  const moving = list.filter((one) => keys.includes(keyOf(one)));
  const rest = list.filter((one) => !keys.includes(keyOf(one)));
  return [...rest.slice(0, to), ...moving, ...rest.slice(to)];
}
