"use client";
import { Pages } from "@/desk/Pages";
import { looks, useLines } from "@/desk/letters";
import { Marks } from "@/desk/Sheet";
import type { Job } from "@/engine/jobs";
import { type Corner, type Face, faces, numberAt } from "@/engine/place";
import type { Drawn } from "@/engine/stamp";
import { t } from "@/i18n";
import { useLocale } from "@/use-locale";
import { Bench } from "../Bench";
import { Check, Choices, Colour, Count, Group, Select, Slider } from "../fields";
import { type BodyProps, faceNames, inks, LeftOver, lightEnough, named, pagesWord, ScopeField, Stage, useOpenWork, usePageWidth, usePdfIntake } from "../parts";
import { everyPage, everything, pagesOf, type Scope, scopeOf } from "../pick";
import { Places } from "../Places";
import { useResult } from "../result";
import { Slip } from "../Slip";
import { useBegun, useWork } from "../work";

const formats = ["n", "page-n", "n-of-total", "page-n-of-total", "dash-n"] as const;
type Format = (typeof formats)[number];
export function labelOf(format: Format, page: number | string, total: number | string): string {
  switch (format) {
    case "page-n":
      return t("Page {page}", { page });
    case "page-n-of-total":
      return t("Page {page} of {total}", { page, total });
    case "n-of-total":
      return `${page} / ${total}`;
    case "dash-n":
      return `– ${page} –`;
    default:
      return `${page}`;
  }
}
const spots = ["top-left", "top-center", "top-right", "bottom-left", "bottom-center", "bottom-right"] as const satisfies readonly Corner[];
type State = { corner: Corner; mirror: boolean; format: Format; start: number; size: number; margin: number; colour: string; face: Face; scope: Scope; name: string };
const usual: State = { corner: "bottom-center", mirror: false, format: "n", start: 1, size: 11, margin: 28, colour: "#15203f", face: "helvetica", scope: everyPage, name: "" };
const slug = "add-page-numbers";

export default function Numbers({ desk, paper }: BodyProps) {
  useLocale();
  const count = paper.pages.length;
  const work = useWork<State>(slug, paper.id, desk, (last) => ({ ...usual, ...last, scope: everyPage, name: "" }));
  const { corner, mirror, format, start, size, margin, colour, face, scope, name } = work.value;
  const begun = useBegun(paper);
  const intake = usePdfIntake();
  const wide = usePageWidth(slug, desk, 270, 150, 620);
  const { pages, trouble } = pagesOf(scope, count);
  const last = start + pages.length - 1;
  const labels = pages.map((page, index) => ({ page, text: labelOf(format, start + index, last) }));
  const lines = useLines(labels.map(({ text }) => text), face, colour);
  const drawn: Record<string, Drawn> = {};
  for (const [text, line] of lines ?? []) if (line.drawn) drawn[text] = line.drawn;
  const job: Job | null = labels.length && lines ? { do: "number", file: paper.id, name: paper.name, look: { labels, drawn, corner, mirror, size, margin, colour, face } } : null;
  const result = useResult(job, begun && paper.size <= lightEnough);
  const suggested = named(paper, "numbered.pdf");
  useOpenWork(slug, paper.id, job, `${name || suggested}.pdf`, work.touched);
  const set = (change: Partial<State>, label?: string) => work.set((now) => ({ ...now, ...change }), label);
  const at = new Map(labels.map(({ page, text }) => [page, text]));
  const sides = corner.endsWith("left") || corner.endsWith("right");

  return (
    <Bench
      slug={slug}
      paper={paper}
      history={work}
      intake={intake}
      page={wide}
      options={
        <>
          <Group title="Position">
            <div className="beside">
              <Places value={corner} only={spots} onChange={(next) => set({ corner: next })} />
              <Check label="Outer edge, as in a book" checked={mirror} disabled={!sides} hint={sides ? "Left and right change places on every second page." : "Works for numbers at the left or at the right."} onChange={(next) => set({ mirror: next })} />
            </div>
          </Group>
          <Group title="Number format">
            <Choices
              label="Number format"
              value={format}
              choices={formats.map((value) => ({ value, label: <span data-user-content="">{labelOf(value, 1, count)}</span> }))}
              onChange={(next) => set({ format: next })}
            />
            <Count label="Start at" value={start} min={0} max={999_999} onChange={(next) => set({ start: next }, "start")} />
          </Group>
          <Group title="Pages to number">
            <ScopeField label="All pages" scope={scope} count={count} onChange={(next) => set({ scope: next }, "scope")} />
          </Group>
          <Group title="Look">
            <Select label="Font" value={face} choices={faces.map((value) => ({ value, label: faceNames[value] }))} onChange={(next) => set({ face: next })} />
            <Slider label="Font size" value={size} min={6} max={36} unit="pt" onChange={(next) => set({ size: next }, "size")} />
            <Slider label="Margin" value={margin} min={6} max={96} unit="pt" onChange={(next) => set({ margin: next }, "margin")} />
            <Colour label="Color" value={colour} presets={inks} onChange={(next) => set({ colour: next }, "colour")} />
          </Group>
        </>
      }
      slip={
        <Slip
          tool={slug}
          before={{ pages: count, size: paper.size }}
          after={pagesWord(count)}
          result={result}
          name={name}
          suggested={suggested}
          onName={(next) => work.amend((now) => ({ ...now, name: next }))}
          ending="pdf"
          blocked={paper.locked ? t("This file cannot be changed.") : trouble ? t("Write down which pages to number.") : undefined}
        />
      }
    >
      <LeftOver tool={slug} desk={desk} paper={paper} />
      <Stage paper={paper}>
        <Pages
          paper={paper}
          cells={everything(count).map((page) => ({ key: `${page}`, page }))}
          label={({ page }) => (at.has(page) ? t("Page {page}: “{label}” is printed on it", { page: page + 1, label: at.get(page) ?? "" }) : t("Page {page}: nothing is printed on it", { page: page + 1 }))}
          onPress={({ page }) => {
            const next = pages.includes(page) ? pages.filter((one) => one !== page) : [...pages, page].sort((a, b) => a - b);
            if (next.length) set({ scope: scopeOf(next, count) });
          }}
          pressed={({ page }) => at.has(page)}
          tone={({ page }) => (at.has(page) ? "" : "dim")}
          over={({ page }) => {
            const text = at.get(page);
            const line = text === undefined ? undefined : lines?.get(text);
            const look = paper.pages[page];
            if (text === undefined || !line || !look) return null;
            const box = { width: line.width * size, height: line.height * size };
            const { x, y } = numberAt(look, box, page, { corner, mirror, margin });
            return (
              <Marks look={look}>
                {line.url ? (
                  <image href={line.url} x={x} y={look.height - y - box.height} width={box.width} height={box.height} />
                ) : (
                  <text x={x} y={look.height - y} fontSize={size} fill={colour} fontFamily={looks[face].family} fontWeight={looks[face].weight} textLength={box.width} lengthAdjust="spacingAndGlyphs">
                    {text}
                  </text>
                )}
              </Marks>
            );
          }}
          foot={({ page }) => <span>{at.has(page) ? <strong data-user-content="">{at.get(page)}</strong> : "No number"}</span>}
        />
      </Stage>
    </Bench>
  );
}
