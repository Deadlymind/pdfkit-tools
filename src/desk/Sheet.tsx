"use client";
// One page as it lies on the desk: white paper with whatever a tool puts on it.
import { type CSSProperties, memo, type ReactNode, useEffect, useRef, useState } from "react";
import { SamplePage } from "@/sample/Page";
import type { Look, Paper } from "./desk";
import { isStopped } from "./work";
import { keptPicture, thumb } from "./thumbs";

/** A page of a file that somebody brought, painted once it comes into view. */
const PagePicture = memo(function PagePicture({ id, page, look }: { id: string; page: number; look: Look }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [state, setState] = useState<"waiting" | "ready" | "failed">("waiting");
  useEffect(() => {
    const target = canvas.current;
    if (!target) return;
    let seen = false;
    let has = 0;
    let stop = new AbortController();
    const show = (from: HTMLCanvasElement) => {
      if (!from.width) return;
      target.width = from.width;
      target.height = from.height;
      target.getContext("2d")?.drawImage(from, 0, 0);
      has = from.width;
      setState("ready");
    };
    const draw = () => {
      const width = target.clientWidth;
      if (!seen || !width) return;
      const wish = Math.ceil(Math.min(width * Math.min(2.5, window.devicePixelRatio || 1), 2400));
      const old = keptPicture(id, page);
      if (old && !has) show(old);
      // A little larger or smaller is not worth another try.
      if (has >= wish * 0.92 && has <= wish * 3) return;
      stop.abort();
      stop = new AbortController();
      const { signal } = stop;
      thumb(id, page, wish, look.width, signal).then(
        (made) => {
          if (!signal.aborted) show(made);
        },
        (error) => {
          if (!signal.aborted && !isStopped(error) && !has) setState("failed");
        },
      );
    };
    const sight = new IntersectionObserver(
      (entries) => {
        // While a page starts, several reports can arrive at once, and only the last one is true.
        seen = entries[entries.length - 1].isIntersecting;
        if (seen) draw();
        else {
          stop.abort();
          // A picture far away from what is on screen only takes up memory.
          if (has) {
            target.width = 1;
            target.height = 1;
            has = 0;
            setState("waiting");
          }
        }
      },
      { rootMargin: "600px 200px" },
    );
    let timer: ReturnType<typeof setTimeout> | undefined;
    const size = new ResizeObserver(() => {
      clearTimeout(timer);
      timer = setTimeout(draw, 120);
    });
    sight.observe(target);
    size.observe(target);
    return () => {
      stop.abort();
      clearTimeout(timer);
      sight.disconnect();
      size.disconnect();
    };
  }, [id, page, look.width]);
  return (
    <>
      <canvas ref={canvas} className="page-picture" data-state={state} aria-hidden="true" />
      {state === "failed" ? <span className="page-failed">Preview unavailable</span> : null}
    </>
  );
});

export type SheetProps = {
  paper: Pick<Paper, "id" | "sample" | "pages">;
  page: number;
  /** Turned clockwise on the desk, in degrees. More than one round is fine. */
  turn?: number;
  children?: ReactNode;
  className?: string;
  style?: CSSProperties;
  /** Empty paper: everything on it is drawn by the children. */
  bare?: boolean;
};
/** What is drawn on it goes in as children: an SVG in points lies exactly on the page. */
export function Sheet({ paper, page, turn = 0, children, className = "", style, bare }: SheetProps) {
  const look = paper.pages[page] ?? { width: 595, height: 842 };
  return (
    <span className={`sheet ${className}`} style={{ aspectRatio: `${look.width} / ${look.height}`, ...(turn ? { rotate: `${turn}deg` } : {}), ...style }} data-page={page + 1}>
      {bare ? null : paper.sample ? <SamplePage which={paper.sample} page={page} /> : <PagePicture id={paper.id} page={page} look={look} />}
      {children}
    </span>
  );
}

/** A drawing on top of a page, in points from the upper left corner. */
export function Marks({ look, children, className = "" }: { look: Look; children: ReactNode; className?: string }) {
  return (
    <svg className={`marks ${className}`} viewBox={`0 0 ${look.width} ${look.height}`} aria-hidden="true">
      {children}
    </svg>
  );
}
