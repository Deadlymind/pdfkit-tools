"use client";

import { t } from "@/i18n";
import { useLocale } from "@/use-locale";
import type { PDFDocumentProxy, RenderTask } from "pdfjs-dist";
import type React from "react";
import { useEffect, useRef, useState } from "react";

import { releaseCanvas, renderPage } from "@/lib/pdf/pdfjs";
import { cn } from "@/lib/utils";

/**
 * Renders one page at a readable size with an overlay layer sized exactly to
 * the page. The overlay is a CSS size container, so children can use cqw/cqh/
 * cqmin units to approximate how content will be placed on the real page.
 */
export function PagePreview({
  doc,
  pageIndex,
  maxWidth = 420,
  maxHeight = 520,
  overlay,
  className,
}: {
  doc: PDFDocumentProxy;
  pageIndex: number;
  maxWidth?: number;
  maxHeight?: number;
  /** Overlay content, or a function receiving the displayed page size in PDF points. */
  overlay?: React.ReactNode | ((page: { width: number; height: number }) => React.ReactNode);
  className?: string;
}) {
  useLocale();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState<{ w: number; h: number; ptW: number; ptH: number } | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let cancelled = false;
    let task: RenderTask | null = null;
    (async () => {
      try {
        const page = await doc.getPage(pageIndex + 1);
        if (cancelled) return;
        const base = page.getViewport({ scale: 1 });
        const cssScale = Math.min(maxWidth / base.width, maxHeight / base.height);
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        task = renderPage(page, canvas, { scale: cssScale * dpr });
        await task.promise;
        if (!cancelled) setSize({ w: base.width * cssScale, h: base.height * cssScale, ptW: base.width, ptH: base.height });
      } catch {
        // Cancelled or failed renders simply leave the skeleton visible.
      }
    })();
    return () => {
      cancelled = true;
      task?.cancel();
    };
  }, [doc, pageIndex, maxWidth, maxHeight]);

  useEffect(() => {
    const canvas = canvasRef.current;
    return () => {
      if (canvas) releaseCanvas(canvas);
    };
  }, []);

  return (
    <div className={cn("flex justify-center", className)}>
      <div
        className={cn(
          "relative overflow-hidden rounded-sm bg-white shadow-[0_2px_10px_rgb(0_0_0/0.12),0_0_0_1px_rgb(0_0_0/0.06)]",
          !size && "aspect-[1/1.414] w-full max-w-[320px] animate-pulse bg-muted",
        )}
        style={size ? { width: size.w, maxWidth: "100%", aspectRatio: `${size.w} / ${size.h}` } : undefined}
      >
        <canvas
          ref={canvasRef}
          className={cn("block h-full w-full", !size && "invisible")}
          aria-label={t("Preview of page {page}", { page: pageIndex + 1 })}
        />
        {size && (
          <div translate="no" dir="ltr" className="pointer-events-none absolute inset-0 overflow-hidden [container-type:size]">
            {typeof overlay === "function" ? overlay({ width: size.ptW, height: size.ptH }) : overlay}
          </div>
        )}
      </div>
    </div>
  );
}
