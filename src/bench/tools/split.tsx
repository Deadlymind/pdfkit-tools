"use client";
import { Download, Scissors } from "lucide-react";
import { useState } from "react";
import { Pages } from "@/desk/Pages";
import { isStopped } from "@/desk/work";
import type { Job } from "@/engine/jobs";
import { type PageRange, parsePageRanges, portions, rangeLabel } from "@/engine/ranges";
import { type Say, said, troubleOf } from "@/engine/say";
import { zip } from "@/engine/zip";
import { plural, t } from "@/i18n";
import { fileName, readableSize, save, toast } from "@/kit";
import { useLocale } from "@/use-locale";
import { Bench } from "../Bench";
import { Choices, Group, Slider, TextField } from "../fields";
import { type BodyProps, LeftOver, lightEnough, named, pagesNamed, Stage, stemOf, usePageWidth, usePdfIntake } from "../parts";
import { everything } from "../pick";
import { useResult } from "../result";
import { Slip } from "../Slip";
import { useBegun, useWork } from "../work";

type Mode = "ranges" | "every" | "single" | "chapters";
type State = { mode: Mode; text: string; size: number; name: string };
const slug = "split-pdf";

/** Every part begins with a bookmark. What comes before the first one is a part of its own. */
export function chapterParts(pages: readonly number[], count: number): PageRange[] {
  const starts = [...new Set([0, ...pages])].filter((page) => page < count).sort((a, b) => a - b);
  return starts.map((start, index) => ({ start, end: (starts[index + 1] ?? count) - 1 }));
}
/** The parts after a cut behind a page was made, or taken back. Pages that belonged to no part come along again. */
export function cutBehind(parts: readonly PageRange[], page: number, count: number): PageRange[] {
  const cuts = new Set(parts.flatMap(({ start, end }) => [start - 1, end]).filter((at) => at >= 0 && at < count - 1));
  if (!cuts.delete(page)) cuts.add(page);
  const ends = [...cuts].sort((a, b) => a - b);
  return [...ends, count - 1].map((end, index) => ({ start: index ? ends[index - 1] + 1 : 0, end }));
}

export default function Split({ desk, paper }: BodyProps) {
  useLocale();
  const count = paper.pages.length;
  const marks = [...new Set((paper.chapters ?? []).map(({ page }) => page))];
  const work = useWork<State>(slug, paper.id, desk, (last) => ({ mode: last?.mode && (last.mode !== "chapters" || marks.length > 1) ? last.mode : "ranges", text: paper.sample === "book" ? "1, 2-4, 5-8" : count > 1 ? `1-${Math.ceil(count / 2)}, ${Math.ceil(count / 2) + 1}-${count}` : "1", size: last?.size ?? 2, name: "" }));
  const { mode, text, size, name } = work.value;
  const begun = useBegun(paper);
  const intake = usePdfIntake();
  const wide = usePageWidth(slug, desk, 180);
  const [single, setSingle] = useState<number | null>(null);
  let parts: PageRange[] = [];
  let trouble: Say | undefined;
  if (mode === "ranges") {
    try {
      parts = parsePageRanges(text, count);
    } catch (error) {
      trouble = troubleOf(error);
    }
  } else parts = mode === "chapters" ? chapterParts(marks, count) : portions(count, mode === "single" ? 1 : size);
  const job: Job | null = parts.length ? { do: "split", file: paper.id, name: paper.name, parts } : null;
  const result = useResult(job, begun && paper.size <= lightEnough && parts.length <= 60);
  const several = parts.length > 1;
  const pad = String(parts.length).length;
  /** "map_2_pages-4-8", as many digits in front as the last one needs, so that the files stay in order. */
  const partName = (index: number) => `${stemOf(paper.name)}_${String(index + 1).padStart(pad, "0")}_${t(parts[index].start === parts[index].end ? "page-{range}" : "pages-{range}", { range: rangeLabel(parts[index]) })}`;
  const suggested = several ? named(paper, "split.zip") : parts.length ? partName(0) : named(paper, "split.zip");
  const set = (change: Partial<State>, label?: string) => work.set((now) => ({ ...now, ...change }), label);
  const partOf = everything(count).map((page) => parts.findIndex(({ start, end }) => page >= start && page <= end));

  const saveOne = async (index: number) => {
    if (single !== null) return;
    setSingle(index);
    try {
      const { files } = await result.get();
      save(new Blob([new Uint8Array(files[index].bytes)], { type: "application/pdf" }), fileName(partName(index), "pdf"));
    } catch (error) {
      if (!isStopped(error)) toast.error(said(troubleOf(error)));
    }
    setSingle(null);
  };

  return (
    <Bench
      slug={slug}
      paper={paper}
      history={work}
      intake={intake}
      page={wide}
      options={
        <>
          <Group title="Where to cut">
            <Choices
              label="Where to cut"
              value={mode}
              choices={[
                { value: "ranges", label: "Custom ranges" },
                { value: "every", label: "Every N pages" },
                { value: "single", label: "Every page" },
                ...(marks.length > 1 ? [{ value: "chapters" as const, label: "At bookmarks" }] : []),
              ]}
              onChange={(next) => set({ mode: next })}
            />
            {mode === "ranges" ? <TextField label="Page ranges" value={text} placeholder="1-3, 4-8" ltr wrong={trouble && said(trouble)} hint="Every range becomes a file. Or click the scissors between two pages." onChange={(next) => set({ text: next }, "text")} /> : null}
            {mode === "every" ? <Slider label="Pages per file" value={size} min={1} max={Math.max(2, count)} onChange={(next) => set({ size: next }, "size")} /> : null}
          </Group>
          {parts.length ? (
            <Group title={<span data-user-content="">{plural(parts.length, "{count} file", "{count} files")}</span>}>
              <ol className="parts">
                {parts.slice(0, 200).map((part, index) => (
                  <li key={index}>
                    <span data-user-content="">
                      <strong>{index + 1}</strong>
                      {pagesNamed(everything(part.end - part.start + 1).map((page) => page + part.start))}
                    </span>
                    <small data-user-content="">{result.made?.files[index] ? readableSize(result.made.files[index].bytes.length) : ""}</small>
                    <button type="button" className="icon-btn" disabled={Boolean(paper.locked)} aria-busy={single === index || undefined} aria-label={t("Download {name}", { name: `${partName(index)}.pdf` })} title={t("Download {name}", { name: `${partName(index)}.pdf` })} onClick={() => void saveOne(index)}>
                      <Download size={17} aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ol>
              {parts.length > 200 ? <p className="hint">The list shows the first 200 files. The ZIP has all of them.</p> : null}
            </Group>
          ) : null}
        </>
      }
      slip={
        <Slip
          tool={slug}
          before={{ pages: count, size: paper.size }}
          after={plural(parts.length, "{count} file", "{count} files")}
          result={result}
          name={name}
          suggested={suggested}
          onName={(next) => work.amend((now) => ({ ...now, name: next }))}
          ending={several ? "zip" : "pdf"}
          blocked={paper.locked ? t("This file cannot be changed.") : trouble ? t("Check the page ranges.") : undefined}
          pack={several ? ({ files }) => zip(files.map(({ bytes }, index) => ({ name: `${partName(index)}.pdf`, bytes: new Uint8Array(bytes) }))) : undefined}
        />
      }
    >
      <LeftOver tool={slug} desk={desk} paper={paper} />
      <Stage paper={paper}>
        <Pages
          paper={paper}
          cells={everything(count).map((page) => ({ key: `${page}`, page }))}
          label={({ page }) => (partOf[page] < 0 ? t("Page {page}: in no file", { page: page + 1 }) : t("Page {page}: in file {file}", { page: page + 1, file: partOf[page] + 1 }))}
          tone={({ page }) => (partOf[page] < 0 ? "dim" : partOf[page] % 2 ? "second" : "first")}
          foot={({ page }) => (
            <span>
              <strong data-user-content="">{page + 1}</strong>
              {partOf[page] < 0 ? <em>left out</em> : page === 0 || partOf[page] !== partOf[page - 1] ? <em data-user-content="">{t("File {number}", { number: partOf[page] + 1 })}</em> : null}
            </span>
          )}
          after={({ page }) => {
            if (page === count - 1) return null;
            const cut = partOf[page] !== partOf[page + 1] || partOf[page] < 0;
            const words = cut ? t("Join page {page} and page {next} again", { page: page + 1, next: page + 2 }) : t("Cut between page {page} and page {next}", { page: page + 1, next: page + 2 });
            return (
              <button
                type="button"
                className="cut-here"
                data-cut={cut || undefined}
                aria-pressed={cut}
                aria-label={words}
                title={words}
                onClick={() => set({ mode: "ranges", text: cutBehind(parts.length ? parts : [{ start: 0, end: count - 1 }], page, count).map(rangeLabel).join(", ") })}
              >
                <Scissors size={16} aria-hidden="true" />
              </button>
            );
          }}
        />
      </Stage>
    </Bench>
  );
}
