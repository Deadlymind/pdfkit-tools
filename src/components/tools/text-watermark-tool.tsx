"use client";

import { useId, useMemo, useState } from "react";

import { Input } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import { DEFAULT_SCOPE, PageScopePicker, type PageScopeValue, resolveScope } from "@/components/workspace/page-scope";
import { PagePreview } from "@/components/workspace/page-preview";
import { ActionArea, FileSummary, OptionGroup, Panel, Segmented, WorkspaceLayout } from "@/components/workspace/shell";
import { type LoadedPdf, SinglePdfTool } from "@/components/workspace/single-pdf-tool";
import { useTask } from "@/hooks/use-task";
import { pdfBlob } from "@/lib/files";
import { addTextWatermark, type WatermarkFont, type WatermarkLayout } from "@/lib/pdf/operations";

const FONTS: { value: WatermarkFont; label: string; css: string }[] = [
  { value: "helvetica-bold", label: "Sans bold", css: "700 1em Helvetica, Arial, sans-serif" },
  { value: "helvetica", label: "Sans", css: "400 1em Helvetica, Arial, sans-serif" },
  { value: "times", label: "Serif", css: "700 1em 'Times New Roman', Times, serif" },
  { value: "courier", label: "Mono", css: "700 1em 'Courier New', Courier, monospace" },
];

/** Characters representable in WinAnsi (standard PDF fonts), approximately Latin-1 + common symbols. */
const UNSUPPORTED = /[^ -~\u00a0-\u00ff\u2013\u2014\u2018\u2019\u201c\u201d\u2022\u2026\u20ac\u2122\u0152\u0153\u0160\u0161\u0178\u017d\u017e\u0192\u02c6\u02dc\u201a\u201e\u2020\u2021\u2030\u2039\u203a]/;

export default function TextWatermarkTool() {
  return <SinglePdfTool>{(pdf) => <TextWatermarkWorkspace {...pdf} />}</SinglePdfTool>;
}

function TextWatermarkWorkspace({ file, bytes, doc, pageCount, base, reset }: LoadedPdf) {
  const [text, setText] = useState("CONFIDENTIAL");
  const [font, setFont] = useState<WatermarkFont>("helvetica-bold");
  const [fontSize, setFontSize] = useState(64);
  const [color, setColor] = useState("#dc2626");
  const [opacity, setOpacity] = useState(25);
  const [angle, setAngle] = useState(45);
  const [layout, setLayout] = useState<WatermarkLayout>("center");
  const [scope, setScope] = useState<PageScopeValue>(DEFAULT_SCOPE);
  const task = useTask();
  const ids = { text: useId(), color: useId() };

  const resolved = useMemo(() => resolveScope(scope, pageCount), [scope, pageCount]);
  const pages = resolved.pages ?? [];
  const trimmed = text.trim();
  const textError = !trimmed
    ? "Enter the watermark text."
    : UNSUPPORTED.test(trimmed)
      ? "Only Latin characters are supported by the standard PDF fonts."
      : null;

  const set =
    <T,>(setter: (v: T) => void) =>
    (v: T) => {
      task.reset();
      setter(v);
    };

  const run = () =>
    task.run(async (progress) => {
      const out = await addTextWatermark(
        bytes,
        { text: trimmed, font, fontSize, color, opacity: opacity / 100, angle, layout, pages },
        progress,
      );
      return [{ name: `${base}_watermarked.pdf`, blob: pdfBlob(out) }];
    });

  const cssFont = FONTS.find((f) => f.value === font)?.css;

  return (
    <WorkspaceLayout
      main={
        <>
          <FileSummary name={file.name} size={file.size} pageCount={pageCount} onReset={reset} disabled={task.busy} />
          <div className="rounded-2xl border bg-muted/30 p-4 sm:p-8">
            <PagePreview
              doc={doc}
              pageIndex={pages[0] ?? 0}
              overlay={(page) => {
                // Mirrors the PDF logic: size is relative to the shorter page side (A4 = 595pt).
                const sizePt = fontSize * (Math.min(page.width, page.height) / 595);
                const fontCss = `${(sizePt / page.width) * 100}cqw`;
                const label = (
                  <span
                    className="whitespace-nowrap leading-none"
                    style={{ font: cssFont, fontSize: fontCss, color, opacity: opacity / 100 }}
                  >
                    {trimmed || " "}
                  </span>
                );
                if (layout === "center") {
                  return (
                    <div
                      className="absolute top-1/2 left-1/2"
                      style={{ transform: `translate(-50%, -50%) rotate(${-angle}deg)` }}
                    >
                      {label}
                    </div>
                  );
                }
                return (
                  <div
                    className="absolute top-1/2 left-1/2 flex w-[260%] flex-col items-center"
                    style={{
                      transform: `translate(-50%, -50%) rotate(${-angle}deg)`,
                      gap: `calc(${fontCss} * 3.5)`,
                    }}
                  >
                    {Array.from({ length: 14 }, (_, row) => (
                      <div
                        key={row}
                        className="flex"
                        style={{
                          gap: `calc(${fontCss} * 2)`,
                          marginLeft: row % 2 ? `calc(${fontCss} * 4)` : 0,
                        }}
                      >
                        {Array.from({ length: 8 }, (_, col) => (
                          <span key={col}>{label}</span>
                        ))}
                      </div>
                    ))}
                  </div>
                );
              }}
            />
            <p className="mt-4 text-center text-xs text-muted-foreground">
              Live preview of page {(pages[0] ?? 0) + 1}. Tiled spacing in the PDF may differ slightly.
            </p>
          </div>
        </>
      }
      aside={
        <Panel title="Watermark options">
          <div className="space-y-5">
            <OptionGroup label="Text" htmlFor={ids.text}>
              <Input
                id={ids.text}
                value={text}
                maxLength={120}
                onChange={(e) => set(setText)(e.target.value)}
                aria-invalid={Boolean(textError)}
              />
              {textError && <p className="text-xs text-destructive">{textError}</p>}
            </OptionGroup>
            <OptionGroup label="Font">
              <Segmented name="font" value={font} onChange={set(setFont)} options={FONTS} columns={4} />
            </OptionGroup>
            <OptionGroup label="Layout">
              <Segmented
                name="layout"
                value={layout}
                onChange={set(setLayout)}
                options={[
                  { value: "center", label: "Centered" },
                  { value: "tiled", label: "Tiled" },
                ]}
              />
            </OptionGroup>
            <div className="grid grid-cols-[1fr_auto] items-end gap-3">
              <OptionGroup label={`Size · ${fontSize} pt`}>
                <Slider value={[fontSize]} min={12} max={160} step={2} onValueChange={([v]) => set(setFontSize)(v)} aria-label="Font size" />
              </OptionGroup>
              <Input
                id={ids.color}
                type="color"
                value={color}
                onChange={(e) => set(setColor)(e.target.value)}
                className="h-8 w-12 cursor-pointer p-1"
                aria-label="Watermark color"
              />
            </div>
            <OptionGroup label={`Opacity · ${opacity}%`}>
              <Slider value={[opacity]} min={5} max={100} step={5} onValueChange={([v]) => set(setOpacity)(v)} aria-label="Opacity" />
            </OptionGroup>
            <OptionGroup label={`Rotation · ${angle}°`}>
              <Slider value={[angle]} min={-90} max={90} step={5} onValueChange={([v]) => set(setAngle)(v)} aria-label="Rotation" />
            </OptionGroup>
            <PageScopePicker value={scope} onChange={set(setScope)} pageCount={pageCount} error={resolved.error} />
            <ActionArea
              task={task.state}
              actionLabel="Add watermark"
              onAction={run}
              disabledReason={textError ?? resolved.error ?? (pages.length === 0 ? "Choose at least one page." : null)}
              onBack={task.reset}
              onReset={reset}
              zipName={`${base}.zip`}
            />
          </div>
        </Panel>
      }
    />
  );
}
