"use client";
import { type CSSProperties, useMemo } from "react";
import { Sheet } from "@/desk/Sheet";
import type { Paper } from "@/desk/store";
import { impose, isTurned, type SheetLook, type Side } from "@/engine/impose";
import type { Job } from "@/engine/jobs";
import type { PaperName } from "@/engine/place";
import { plural, t } from "@/i18n";
import { useLocale } from "@/use-locale";
import { Bench } from "../Bench";
import { Check, Choices, Group, Select, Slider } from "../fields";
import { type BodyProps, LeftOver, lightEnough, named, Stage, useOpenWork, usePageWidth, usePdfIntake } from "../parts";
import { useResult } from "../result";
import { Slip } from "../Slip";
import { useBegun, useWork } from "../work";

type Booklet = Extract<SheetLook, { kind: "booklet" }>;
type Grid = Extract<SheetLook, { kind: "grid" }>;
type State = { kind: "booklet" | "grid"; booklet: Booklet; grid: Grid; name: string };
const slug = "booklet-pdf";
const paperNames: { value: PaperName; label: string }[] = [
  { value: "a4", label: "A4" },
  { value: "a3", label: "A3" },
  { value: "a5", label: "A5" },
  { value: "letter", label: "Letter" },
  { value: "legal", label: "Legal" },
  { value: "tabloid", label: "Tabloid" },
];
const usual: Omit<State, "name"> = {
  kind: "booklet",
  booklet: { kind: "booklet", paper: "a4", binding: "left", fold: 0, margin: 0, flip: "short" },
  grid: { kind: "grid", paper: "a4", count: 2, order: "rows", reversed: false, margin: 14, lines: true },
};

/** One side of a sheet with its pages, as the printer lays it down. */
export function SideOf({ side, look, paper }: { side: Side; look: SheetLook; paper: Pick<Paper, "id" | "sample" | "pages"> }) {
  const { size, slots } = side;
  const share = (value: number, whole: number) => `${(value / whole) * 100}%`;
  return (
    <span className="side" style={{ aspectRatio: `${size.width} / ${size.height}`, rotate: isTurned(side, look) ? "180deg" : undefined }}>
      {slots.map(({ page, at, box }, index) => {
        const place = at ?? box;
        const style: CSSProperties = { position: "absolute", left: share(place.x, size.width), bottom: share(place.y, size.height), width: share(place.width, size.width), height: share(place.height, size.height) };
        return page === null ? (
          <span key={index} className="empty-place" style={style} />
        ) : (
          <span key={index} style={style} className={look.kind === "grid" && look.lines ? "framed" : undefined}>
            <Sheet paper={paper} page={page} />
          </span>
        );
      })}
      {look.kind === "booklet" ? <span className="fold" /> : null}
    </span>
  );
}

export default function Sheets({ desk, paper }: BodyProps) {
  useLocale();
  const count = paper.pages.length;
  const work = useWork<State>(slug, paper.id, desk, (last) => ({ ...usual, ...last, name: "" }));
  const { kind, booklet, grid, name } = work.value;
  const begun = useBegun(paper);
  const intake = usePdfIntake();
  const wide = usePageWidth(slug, desk, 300, 180, 640);
  const look: SheetLook = kind === "booklet" ? booklet : grid;
  const sides = useMemo(() => impose(paper.pages, look), [paper.pages, look]);
  const sheets: Side[][] = [];
  for (const side of sides) (sheets[side.sheet] ??= []).push(side);
  const blank = sides.reduce((sum, { slots }) => sum + slots.filter(({ page }) => page === null).length, 0);
  const job: Job | null = count ? { do: "sheets", file: paper.id, name: paper.name, look } : null;
  const result = useResult(job, begun && paper.size <= lightEnough);
  const suggested = named(paper, kind === "booklet" ? "booklet.pdf" : "sheets.pdf");
  useOpenWork(slug, paper.id, job, `${name || suggested}.pdf`, work.touched);
  const fold = (change: Partial<Booklet>, label?: string) => work.set((now) => ({ ...now, booklet: { ...now.booklet, ...change } }), label);
  const tile = (change: Partial<Grid>, label?: string) => work.set((now) => ({ ...now, grid: { ...now.grid, ...change } }), label);

  return (
    <Bench
      slug={slug}
      paper={paper}
      history={work}
      intake={intake}
      page={wide}
      options={
        <>
          <Group title="Arrange as">
            <Choices
              label="Arrange as"
              value={kind}
              choices={[
                { value: "booklet", label: "Booklet" },
                { value: "grid", label: "Pages per sheet" },
              ]}
              onChange={(next) => work.set((now) => ({ ...now, kind: next }))}
            />
            <p className="tally" data-user-content="">
              {plural(sheets.length, "{count} sheet of paper", "{count} sheets of paper")}
              {kind === "booklet" && blank ? <span>{plural(blank, "{count} page at the end stays empty", "{count} pages at the end stay empty")}</span> : null}
            </p>
          </Group>
          {kind === "booklet" ? (
            <>
              <Group title="Paper and folding">
                <Select label="Paper in your printer" value={booklet.paper} choices={[...paperNames, { value: "double" as const, label: "Two pages wide" }]} onChange={(next) => fold({ paper: next })} />
                <Choices
                  label="Bound at the"
                  value={booklet.binding}
                  choices={[
                    { value: "left", label: "Bound at the left" },
                    { value: "right", label: "Bound at the right" },
                  ]}
                  onChange={(next) => fold({ binding: next })}
                />
                <Select
                  label="Sheets folded together"
                  value={String(booklet.fold)}
                  choices={[{ value: "0", label: "All in one fold" }, ...["1", "2", "3", "4", "5", "6", "8"].map((value) => ({ value, label: value }))]}
                  onChange={(next) => fold({ fold: Number(next) })}
                />
                <Slider label="White around each page" value={booklet.margin} min={0} max={60} unit="pt" onChange={(next) => fold({ margin: next }, "margin")} />
              </Group>
              <Group title="Printer flips on the" hint={booklet.flip === "short" ? "Print on both sides, at actual size, and choose “Flip on short edge”." : "Print on both sides, at actual size, and choose “Flip on long edge”. The backs lie upside down for that."}>
                <Choices
                  label="Printer flips on the"
                  value={booklet.flip}
                  choices={[
                    { value: "short", label: "Short edge" },
                    { value: "long", label: "Long edge" },
                  ]}
                  onChange={(next) => fold({ flip: next })}
                />
              </Group>
            </>
          ) : (
            <>
              <Group title="Pages on one side">
                <Choices label="Pages on one side" value={grid.count} choices={([2, 4, 6, 8, 9, 16] as const).map((value) => ({ value, label: value }))} onChange={(next) => tile({ count: next })} />
                <Select label="Paper in your printer" value={grid.paper} choices={paperNames} onChange={(next) => tile({ paper: next })} />
              </Group>
              <Group title="Order">
                <Choices
                  label="Order"
                  value={grid.order}
                  choices={[
                    { value: "rows", label: "Row by row" },
                    { value: "columns", label: "Column by column" },
                  ]}
                  onChange={(next) => tile({ order: next })}
                />
                <Check label="From right to left" checked={grid.reversed} onChange={(next) => tile({ reversed: next })} />
                <Check label="A thin line around each page" checked={grid.lines} onChange={(next) => tile({ lines: next })} />
                <Slider label="White between the pages" value={grid.margin} min={0} max={60} unit="pt" onChange={(next) => tile({ margin: next }, "margin")} />
              </Group>
            </>
          )}
        </>
      }
      slip={
        <Slip
          tool={slug}
          before={{ pages: count, size: paper.size }}
          after={plural(sides.length, "{count} side", "{count} sides")}
          result={result}
          name={name}
          suggested={suggested}
          onName={(next) => work.amend((now) => ({ ...now, name: next }))}
          ending="pdf"
          blocked={paper.locked ? t("This file cannot be changed.") : undefined}
        />
      }
    >
      <LeftOver tool={slug} desk={desk} paper={paper} />
      <Stage paper={paper}>
        <ol className="sheets">
          {sheets.map((both, index) => (
            <li key={index}>
              <h2 data-user-content="">{t("Sheet {number}", { number: index + 1 })}</h2>
              <div className="both">
                {both.map((side) => (
                  <figure key={String(side.back)}>
                    <SideOf side={side} look={look} paper={paper} />
                    <figcaption>
                      {side.back ? "Back" : "Front"}
                      <span data-user-content="">{side.slots.map(({ page }) => (page === null ? "–" : page + 1)).join("  ")}</span>
                    </figcaption>
                  </figure>
                ))}
              </div>
            </li>
          ))}
        </ol>
      </Stage>
    </Bench>
  );
}
