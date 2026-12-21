"use client";

import { t } from "@/i18n";
import { useLocale } from "@/use-locale";
import { useId, useMemo, useState } from "react";

import { Input } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import { DEFAULT_SCOPE, PageScopePicker, type PageScopeValue, resolveScope } from "@/components/workspace/page-scope";
import { PagePreview } from "@/components/workspace/page-preview";
import { ActionArea, FileSummary, OptionGroup, Panel, Segmented, WorkspaceLayout } from "@/components/workspace/shell";
import { type LoadedPdf, SinglePdfTool } from "@/components/workspace/single-pdf-tool";
import { useTask } from "@/hooks/use-task";
import { pdfBlob } from "@/lib/files";
import {
  addPageNumbers,
  formatPageNumber,
  type NumberFormat,
  type NumberPosition,
} from "@/lib/pdf/operations";
import { cn } from "@/lib/utils";

const POSITIONS: NumberPosition[] = ["top-left", "top-center", "top-right", "bottom-left", "bottom-center", "bottom-right"];

const FORMATS: NumberFormat[] = ["n", "page-n", "n-of-total", "page-n-of-total", "dash-n"];

export default function PageNumbersTool() {
  return <SinglePdfTool>{(pdf) => <PageNumbersWorkspace {...pdf} />}</SinglePdfTool>;
}

function PageNumbersWorkspace({ file, bytes, doc, pageCount, base, reset }: LoadedPdf) {
  useLocale();
  const [position, setPosition] = useState<NumberPosition>("bottom-center");
  const [format, setFormat] = useState<NumberFormat>("n");
  const [startAt, setStartAt] = useState(1);
  const [fontSize, setFontSize] = useState(11);
  const [margin, setMargin] = useState(28);
  const [color, setColor] = useState("#333333");
  const [scope, setScope] = useState<PageScopeValue>(DEFAULT_SCOPE);
  const task = useTask();
  const ids = { start: useId(), color: useId() };

  const resolved = useMemo(() => resolveScope(scope, pageCount), [scope, pageCount]);
  const pages = resolved.pages ?? [];
  const firstPage = pages[0] ?? 0;
  const startValid = Number.isInteger(startAt) && startAt >= 0 && startAt <= 999_999;
  const total = startAt + pages.length - 1;

  const set =
    <T,>(setter: (v: T) => void) =>
    (v: T) => {
      task.reset();
      setter(v);
    };

  const run = () =>
    task.run(async (progress) => {
      const out = await addPageNumbers(
        bytes,
        { position, format, startAt, fontSize, margin, color, pages },
        progress,
      );
      return [{ name: `${base}_${t("numbered.pdf")}`, blob: pdfBlob(out) }];
    });

  const [vertical, horizontal] = position.split("-");
  const sample = formatPageNumber(format, startValid ? startAt : 1, startValid ? Math.max(total, 1) : Math.max(pages.length, 1));

  return (
    <WorkspaceLayout
      main={
        <>
          <FileSummary name={file.name} size={file.size} pageCount={pageCount} onReset={reset} disabled={task.busy} />
          <div className="rounded-2xl border bg-muted/30 p-4 sm:p-8">
            <PagePreview
              doc={doc}
              pageIndex={firstPage}
              overlay={(page) => {
                // Convert PDF points to container units of the preview.
                const pt = (v: number) => `${(v / page.width) * 100}cqw`;
                return (
                  <span
                    dir="auto"
                    className="absolute leading-none whitespace-nowrap"
                    style={{
                      fontFamily: "Helvetica, Arial, 'Loadout Script', sans-serif",
                      fontSize: pt(fontSize),
                      color,
                      [vertical === "top" ? "top" : "bottom"]: pt(margin),
                      ...(horizontal === "left"
                        ? { left: pt(margin) }
                        : horizontal === "right"
                          ? { right: pt(margin) }
                          : { left: "50%", transform: "translateX(-50%)" }),
                    }}
                  >
                    {sample}
                  </span>
                );
              }}
            />
            <p className="mt-4 text-center text-xs text-muted-foreground">
              <span translate="no">{t("Preview of page {page}.", { page: firstPage + 1 })}</span>{" "}Placement is approximate; the final number is drawn precisely in the PDF.
            </p>
          </div>
        </>
      }
      aside={
        <Panel title="Page number options">
          <div className="space-y-5">
            <OptionGroup label="Position">
              <div className="grid grid-cols-3 gap-1.5 rounded-lg border bg-muted/40 p-1.5" role="radiogroup" dir="ltr" aria-label="Position">
                {POSITIONS.map((pos) => (
                  <button
                    key={pos}
                    type="button"
                    role="radio"
                    aria-checked={position === pos}
                    aria-label={pos.replace("-", " ")}
                    onClick={() => set(setPosition)(pos)}
                    className={cn(
                      "flex h-9 items-center rounded-md border bg-background px-2 transition-colors",
                      pos.startsWith("top") ? "items-start pt-1.5" : "items-end pb-1.5",
                      pos.endsWith("left") ? "justify-start" : pos.endsWith("right") ? "justify-end" : "justify-center",
                      position === pos ? "border-primary ring-2 ring-primary/30" : "hover:border-primary/40",
                    )}
                  >
                    <span className={cn("h-1.5 w-4 rounded-full", position === pos ? "bg-primary" : "bg-muted-foreground/40")} />
                  </button>
                ))}
              </div>
            </OptionGroup>

            <OptionGroup label="Format">
              <Segmented name="format" value={format} onChange={set(setFormat)} options={FORMATS.map((value) => ({
                value,
                label: <span translate="no" dir="auto">{formatPageNumber(value, 1, "N")}</span>,
              }))} columns={3} />
            </OptionGroup>

            <div className="grid grid-cols-2 gap-3">
              <OptionGroup label="Start at" htmlFor={ids.start}>
                <Input
                  id={ids.start}
                  type="number"
                  min={0}
                  value={Number.isFinite(startAt) ? startAt : ""}
                  onChange={(e) => set(setStartAt)(Number.parseInt(e.target.value, 10))}
                  aria-invalid={!startValid}
                />
              </OptionGroup>
              <OptionGroup label="Color" htmlFor={ids.color}>
                <Input
                  id={ids.color}
                  type="color"
                  value={color}
                  onChange={(e) => set(setColor)(e.target.value)}
                  className="h-8 cursor-pointer p-1"
                />
              </OptionGroup>
            </div>

            <OptionGroup label={`Font size · ${fontSize} pt`}>
              <Slider value={[fontSize]} min={6} max={36} step={1} onValueChange={([v]) => set(setFontSize)(v)} aria-label="Font size" />
            </OptionGroup>
            <OptionGroup label={`Margin · ${margin} pt`}>
              <Slider value={[margin]} min={6} max={96} step={2} onValueChange={([v]) => set(setMargin)(v)} aria-label="Margin" />
            </OptionGroup>

            <PageScopePicker
              label="Pages to number"
              value={scope}
              onChange={set(setScope)}
              pageCount={pageCount}
              error={resolved.error}
            />

            <ActionArea
              task={task.state}
              actionLabel="Add page numbers"
              onAction={run}
              disabledReason={
                resolved.error ??
                (pages.length === 0 ? "Choose at least one page." : !startValid ? "Enter a valid starting number." : null)
              }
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
