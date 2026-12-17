"use client";

import type { PDFDocumentProxy, RenderTask } from "pdfjs-dist";
import { memo, useEffect, useRef, useState } from "react";

import { releaseCanvas, renderPage } from "@/lib/pdf/pdfjs";
import { cn } from "@/lib/utils";

/* A tiny scheduler so long documents don't render hundreds of pages at once. */
const MAX_CONCURRENT = 3;
let active = 0;
const queue: Array<() => void> = [];

function acquire(): Promise<() => void> {
  return new Promise((resolve) => {
    const start = () => {
      active++;
      let released = false;
      resolve(() => {
        if (released) return;
        released = true;
        active--;
        queue.shift()?.();
      });
    };
    if (active < MAX_CONCURRENT) start();
    else queue.push(start);
  });
}

export interface PageThumbnailProps {
  doc: PDFDocumentProxy;
  pageIndex: number;
  /** Extra clockwise rotation applied in the preview (CSS only). */
  rotation?: number;
  /** Target thumbnail width in CSS pixels. */
  width?: number;
  className?: string;
}

/** Renders a page lazily when it scrolls into view. */
export const PageThumbnail = memo(function PageThumbnail({
  doc,
  pageIndex,
  rotation = 0,
  width = 180,
  className,
}: PageThumbnailProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [visible, setVisible] = useState(false);
  const [rendered, setRendered] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    if (typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: "300px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!visible) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    let cancelled = false;
    let task: RenderTask | null = null;
    let release: (() => void) | null = null;

    (async () => {
      release = await acquire();
      if (cancelled) return release();
      try {
        const page = await doc.getPage(pageIndex + 1);
        if (cancelled) return;
        const base = page.getViewport({ scale: 1 });
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const longest = Math.max(base.width, base.height);
        const scale = ((width * dpr) / longest) * 1.1;
        task = renderPage(page, canvas, { scale });
        await task.promise;
        if (!cancelled) setRendered(true);
      } catch (error) {
        const name = (error as { name?: string } | null)?.name;
        if (!cancelled && name !== "RenderingCancelledException") setFailed(true);
      } finally {
        release?.();
      }
    })();

    return () => {
      cancelled = true;
      task?.cancel();
      release?.();
    };
  }, [visible, doc, pageIndex, width]);

  // Free canvas memory when the thumbnail unmounts.
  useEffect(() => {
    const canvas = canvasRef.current;
    return () => {
      if (canvas) releaseCanvas(canvas);
    };
  }, []);

  return (
    <div
      ref={containerRef}
      className={cn("relative flex aspect-square w-full items-center justify-center overflow-hidden", className)}
    >
      {!rendered && !failed && (
        <div className="absolute inset-[12%] animate-pulse rounded-md bg-muted" aria-hidden />
      )}
      {failed && (
        <div className="absolute inset-[12%] flex items-center justify-center rounded-md border border-dashed text-xs text-muted-foreground">
          Preview unavailable
        </div>
      )}
      <canvas
        ref={canvasRef}
        aria-hidden
        className={cn(
          "max-h-[88%] max-w-[88%] rounded-[3px] bg-white shadow-[0_1px_3px_rgb(0_0_0/0.18),0_0_0_1px_rgb(0_0_0/0.06)] transition-[transform,opacity] duration-300",
          rendered ? "opacity-100" : "opacity-0",
        )}
        style={{ transform: `rotate(${rotation}deg)` }}
      />
    </div>
  );
});
