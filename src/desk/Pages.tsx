"use client";
// The pages of a paper, spread out on the desk. They can be pressed, marked, turned and moved; what that means
// is up to the tool.
import { type KeyboardEvent, type MouseEvent, type ReactNode, type RefObject, useRef, useState } from "react";
import { usual } from "@/engine/impose";
import { t } from "@/i18n";
import { useLocale } from "@/use-locale";
import { useFlip } from "./flip";
import { Sheet } from "./Sheet";
import type { Sort } from "./sort";
import type { Look, Paper } from "./store";

export type Cell = { key: string; page: number };
export type Press = { range: boolean; add: boolean };

/** The share of the width of its place that a page takes, so that pages keep their sizes among each other. */
export function shareOf(look: Look, base: Look, square: boolean): number {
  if (square) return look.width / Math.max(look.width, look.height, Math.max(base.width, base.height) * 0.4);
  return Math.min(1, look.width / base.width, (base.height * 1.12 * look.width) / (look.height * base.width));
}

type Props = {
  paper: Pick<Paper, "id" | "sample" | "pages">;
  cells: readonly Cell[];
  label: (cell: Cell, index: number) => string;
  onPress?: (cell: Cell, how: Press) => void;
  pressed?: (cell: Cell) => boolean;
  /** More about how to use it, for screen readers. */
  help?: string;
  tone?: (cell: Cell, index: number) => string;
  turn?: (cell: Cell) => number;
  over?: (cell: Cell, index: number) => ReactNode;
  foot?: (cell: Cell, index: number) => ReactNode;
  /** Things on the page that can be taken themselves, so they cannot be part of its button. */
  above?: (cell: Cell, index: number) => ReactNode;
  after?: (cell: Cell, index: number) => ReactNode;
  /** Places as high as wide, so that a page can turn in its place. */
  square?: boolean;
  /** Empty paper, on which the tool draws everything itself. */
  bare?: boolean;
  sort?: Sort;
  list?: RefObject<HTMLOListElement | null>;
  onKeyDown?: (event: KeyboardEvent<HTMLOListElement>) => void;
};

export function Pages({ paper, cells, label, onPress, pressed, help, tone, turn, over, foot, above, after, square = false, bare, sort, list, onKeyDown }: Props) {
  const own = useRef<HTMLOListElement>(null);
  const box = list ?? own;
  const [at, setAt] = useState(0);
  useFlip(box, cells.map(({ key }) => key).join(" "));
  const base = usual(paper.pages);
  const active = Math.min(at, cells.length - 1);

  const keys = (event: KeyboardEvent<HTMLOListElement>) => {
    sort?.onKeyDown(event);
    if (!event.isPropagationStopped()) onKeyDown?.(event);
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || !(event.target instanceof HTMLElement) || !event.target.matches(".page")) return;
    const pages = [...event.currentTarget.querySelectorAll<HTMLElement>(".page")];
    const from = pages.indexOf(event.target);
    const first = pages[0]?.closest<HTMLElement>("[data-key]")?.offsetTop ?? 0;
    const across = Math.max(1, pages.filter((page) => Math.abs((page.closest<HTMLElement>("[data-key]")?.offsetTop ?? 0) - first) < 4).length);
    const right = document.documentElement.dir === "rtl" ? -1 : 1;
    const steps: Record<string, number> = { ArrowRight: from + right, ArrowLeft: from - right, ArrowDown: from + across, ArrowUp: from - across, Home: 0, End: pages.length - 1 };
    if (!(event.key in steps)) return;
    const next = pages[steps[event.key]];
    event.preventDefault();
    if (!next) return;
    next.focus();
    setAt(steps[event.key]);
  };
  const press = (cell: Cell, index: number) => (event: MouseEvent) => {
    setAt(index);
    if (sort?.dragged()) return;
    onPress?.(cell, { range: event.shiftKey, add: event.ctrlKey || event.metaKey });
  };

  return (
    <ol ref={box} className={`pages${square ? " square" : ""}`} onPointerDown={sort?.onPointerDown} onKeyDown={keys}>
      {cells.map((cell, index) => {
        const look = paper.pages[cell.page] ?? base;
        const moving = sort?.drag?.keys.includes(cell.key);
        return (
          <li key={cell.key} data-key={cell.key} className={`cell ${tone?.(cell, index) ?? ""}`} data-moving={moving || undefined}>
            <div className="page-box">
              <span className="page-fit" style={{ inlineSize: `${shareOf(look, base, square) * 100}%` }}>
                <Sheet paper={paper} page={cell.page} turn={turn?.(cell)} bare={bare}>
                  {over?.(cell, index)}
                </Sheet>
              </span>
              {/* The button lies over the page, so that its name is all it says. */}
              <button
                type="button"
                className="page cover"
                data-grip=""
                tabIndex={index === active ? 0 : -1}
                aria-pressed={pressed ? pressed(cell) : undefined}
                aria-label={label(cell, index)}
                aria-describedby={help}
                data-user-content=""
                onClick={press(cell, index)}
                onFocus={() => setAt(index)}
              />
              {above ? (
                <div className="above" style={{ inlineSize: `${shareOf(look, base, square) * 100}%` }}>
                  {above(cell, index)}
                </div>
              ) : null}
            </div>
            {foot ? (
              <div className="cell-foot" data-still="">
                {foot(cell, index)}
              </div>
            ) : null}
            {after?.(cell, index)}
          </li>
        );
      })}
      {sort?.gap ? <Gap at={sort.gap} /> : null}
    </ol>
  );
}

/** The line that shows where something will be put down. */
export const Gap = ({ at }: { at: { x: number; y: number; width?: number; height?: number } }) => (
  <li className={at.width ? "gap across" : "gap"} aria-hidden="true" style={{ insetBlockStart: at.y, left: at.x, inlineSize: at.width, blockSize: at.height }} />
);

/** What hangs on the pointer while something is moved, and the same told to those who listen. */
export function Ghost({ sort, children, label, total }: { sort: Sort; children: ReactNode; label: string; total: number }) {
  useLocale();
  const { drag, ended, ghost } = sort;
  const told =
    drag?.by === "keyboard"
      ? t("Moving item at position {position} of {total}.", { position: drag.to + 1, total })
      : ended
        ? ended.moved
          ? t("Item moved to position {position} of {total}.", { position: ended.to + 1, total })
          : t("Move cancelled.")
        : "";
  return (
    <>
      <p className="hidden-text" role="status" data-user-content="">
        {told}
      </p>
      {drag ? (
        <div ref={ghost} className="ghost" data-by={drag.by} aria-hidden="true" data-user-content="">
          {children}
          <span className="ghost-label">{label}</span>
        </div>
      ) : null}
    </>
  );
}
