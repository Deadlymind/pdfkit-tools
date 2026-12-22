"use client";

import { plural, t } from "@/i18n";
import { useLocale } from "@/use-locale";
import { Message } from "@/components/workspace/message";
import { useId, useMemo, useState } from "react";

import { Input } from "@/components/ui/input";
import { createPageItems, PageGrid } from "@/components/workspace/page-grid";
import { ActionArea, FileSummary, OptionGroup, Panel, Segmented, WorkspaceLayout } from "@/components/workspace/shell";
import { type LoadedPdf, SinglePdfTool } from "@/components/workspace/single-pdf-tool";
import { useTask } from "@/hooks/use-task";
import { type UiMessage, errorMessage } from "@/lib/files";
import { chunkRanges, splitPdf } from "@/lib/pdf/operations";
import { type PageRange, parsePageRanges, rangeLabel } from "@/lib/pdf/ranges";
import { cn } from "@/lib/utils";

type Mode = "ranges" | "every" | "single";

const PART_COLORS = [
  "bg-red-500",
  "bg-sky-500",
  "bg-amber-500",
  "bg-emerald-500",
  "bg-violet-500",
  "bg-pink-500",
  "bg-teal-500",
  "bg-orange-500",
];

export default function SplitTool() {
  return <SinglePdfTool>{(pdf) => <SplitWorkspace {...pdf} />}</SinglePdfTool>;
}

function SplitWorkspace({ file, bytes, doc, pageCount, base, reset }: LoadedPdf) {
  useLocale();
  const [mode, setMode] = useState<Mode>("ranges");
  const [rangeText, setRangeText] = useState(() =>
    pageCount > 1 ? `1-${Math.ceil(pageCount / 2)}, ${Math.ceil(pageCount / 2) + 1}-${pageCount}` : "1",
  );
  const [chunk, setChunk] = useState(() => Math.max(1, Math.min(2, pageCount)));
  const task = useTask();
  const items = useMemo(() => createPageItems(pageCount), [pageCount]);
  const inputId = useId();

  const { ranges, error } = useMemo((): { ranges: PageRange[]; error: UiMessage | null } => {
    try {
      if (mode === "single") return { ranges: chunkRanges(pageCount, 1), error: null };
      if (mode === "every") {
        if (!Number.isFinite(chunk) || chunk < 1) return { ranges: [], error: "Enter a number of pages of at least 1." };
        return { ranges: chunkRanges(pageCount, chunk), error: null };
      }
      return { ranges: parsePageRanges(rangeText, pageCount), error: null };
    } catch (e) {
      return { ranges: [], error: errorMessage(e, "Invalid page range.") };
    }
  }, [mode, rangeText, chunk, pageCount]);

  // Which part(s) each page belongs to, for colour-coding the thumbnails.
  const partOfPage = useMemo(() => {
    const map = new Map<number, number>();
    ranges.forEach((r, part) => {
      for (let p = r.start; p <= r.end; p++) if (!map.has(p)) map.set(p, part);
    });
    return map;
  }, [ranges]);

  const run = () => task.run((progress) => splitPdf(bytes, ranges, base, progress));
  const changeOption = (fn: () => void) => {
    task.reset();
    fn();
  };

  return (
    <WorkspaceLayout
      main={
        <>
          <FileSummary name={file.name} size={file.size} pageCount={pageCount} onReset={reset} disabled={task.busy} />
          <PageGrid
            doc={doc}
            items={items}
            caption={(item) => {
              const part = partOfPage.get(item.pageIndex);
              return (
                <>
                  {part !== undefined && (
                    <span className={cn("size-2 rounded-full", PART_COLORS[part % PART_COLORS.length])} aria-hidden />
                  )}
                  <span>
                    {item.pageIndex + 1}
                    {part !== undefined
                      ? <span translate="no"> · {t("Part {part}", { part: part + 1 })}</span>
                      : " · not included"}
                  </span>
                </>
              );
            }}
          />
        </>
      }
      aside={
        <Panel title="Split options">
          <div className="space-y-5">
            <OptionGroup label="Split mode">
              <Segmented
                name="split-mode"
                value={mode}
                onChange={(m) => changeOption(() => setMode(m))}
                options={[
                  { value: "ranges", label: "Custom ranges" },
                  { value: "every", label: "Every N pages" },
                  { value: "single", label: "Every page" },
                ]}
              />
            </OptionGroup>

            {mode === "ranges" && (
              <OptionGroup
                label="Page ranges"
                htmlFor={inputId}
                hint={error ? undefined : "Each comma-separated range becomes its own PDF. Example: 1-3, 4, 5-"}
              >
                <Input
                  id={inputId}
                  dir="ltr"
                  value={rangeText}
                  onChange={(e) => changeOption(() => setRangeText(e.target.value))}
                  aria-invalid={Boolean(error)}
                  placeholder="1-3, 4-6, 7-"
                />
                {error && <p className="text-xs text-destructive"><Message value={error} /></p>}
              </OptionGroup>
            )}

            {mode === "every" && (
              <OptionGroup label="Pages per file" htmlFor={inputId}>
                <Input
                  id={inputId}
                  type="number"
                  min={1}
                  max={pageCount}
                  value={Number.isFinite(chunk) ? chunk : ""}
                  onChange={(e) => changeOption(() => setChunk(Number.parseInt(e.target.value, 10)))}
                  aria-invalid={Boolean(error)}
                />
                {error && <p className="text-xs text-destructive"><Message value={error} /></p>}
              </OptionGroup>
            )}

            {ranges.length > 0 && (
              <div className="space-y-2">
                <p className="text-sm font-medium">
                  <span translate="no">{plural(ranges.length, "{count} output file", "{count} output files")}</span>
                </p>
                <ul className="flex max-h-40 flex-wrap gap-1.5 overflow-y-auto">
                  {ranges.map((r, i) => (
                    <li
                      key={`${r.start}-${r.end}-${i}`}
                      className="flex items-center gap-1.5 rounded-md border bg-muted/40 px-2 py-1 text-xs tabular-nums"
                    >
                      <span className={cn("size-2 rounded-full", PART_COLORS[i % PART_COLORS.length])} aria-hidden />
                      <span translate="no">{r.start === r.end ? t("Page {page}", { page: rangeLabel(r) }) : t("Pages {range}", { range: rangeLabel(r) })}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <ActionArea
              task={task.state}
              actionLabel={ranges.length > 1 ? <span translate="no">{plural(ranges.length, "Split into {count} file", "Split into {count} files")}</span> : "Split PDF"}
              onAction={run}
              disabledReason={error ?? (ranges.length === 0 ? "Enter at least one page range." : null)}
              onBack={task.reset}
              onReset={reset}
              zipName={`${base}_${t("split.zip")}`}
            />
          </div>
        </Panel>
      }
    />
  );
}
