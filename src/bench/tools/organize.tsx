"use client";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { useRef } from "react";
import { Ghost, Pages } from "@/desk/Pages";
import { Sheet } from "@/desk/Sheet";
import { movedTo, placeAmong, useSort } from "@/desk/sort";
import type { Job } from "@/engine/jobs";
import { plural, t } from "@/i18n";
import { useCommands } from "@/kit";
import { useLocale } from "@/use-locale";
import { Bench } from "../Bench";
import { Check, Group } from "../fields";
import { type BodyProps, LeftOver, lightEnough, named, pagesWord, Stage, useOpenWork, usePageWidth, usePdfIntake } from "../parts";
import { everything, pressed } from "../pick";
import { useResult } from "../result";
import { Slip } from "../Slip";
import { useBegun, useWork } from "../work";

type State = { order: number[]; /** Pages, not places. */ picked: number[]; /** The backs were scanned from the last one to the first. */ backwards: boolean; name: string };
const slug = "organize-pdf";

/** Fronts first and backs behind them, sorted into 1, 2, 3 again. */
export function interleaved(order: readonly number[], backwards: boolean): number[] {
  const half = Math.ceil(order.length / 2);
  const fronts = order.slice(0, half);
  const backs = order.slice(half);
  if (backwards) backs.reverse();
  return fronts.flatMap((front, index) => (index < backs.length ? [front, backs[index]] : [front]));
}

export default function Organize({ desk, paper }: BodyProps) {
  useLocale();
  const count = paper.pages.length;
  const work = useWork<State>(slug, paper.id, desk, (last) => ({ order: everything(count), picked: [], backwards: last?.backwards ?? true, name: "" }));
  const { order, picked, backwards, name } = work.value;
  const begun = useBegun(paper);
  const intake = usePdfIntake();
  const wide = usePageWidth(slug, desk, 180);
  const list = useRef<HTMLOListElement>(null);
  const last = useRef<number | null>(null);
  const changed = order.some((page, index) => page !== index);
  const job: Job | null = changed ? { do: "pick", file: paper.id, name: paper.name, pages: order } : null;
  const result = useResult(job, begun && paper.size <= lightEnough);
  const suggested = named(paper, "reordered.pdf");
  useOpenWork(slug, paper.id, job, `${name || suggested}.pdf`, work.touched);
  const arrange = (next: (now: number[]) => number[]) => work.set((now) => ({ ...now, order: next(now.order) }));
  const keys = order.map(String);
  const group = (key: string) => (picked.includes(Number(key)) ? picked.map(String) : [key]);
  const sort = useSort({ list, keys, group, onMove: (moving, to) => arrange((now) => movedTo(now, String, moving, to)) });
  const step = (index: number, by: number) => arrange((now) => movedTo(now, String, [String(now[index])], index + by));
  useCommands([
    { id: "all", title: t("Select all pages"), group: t("Pages"), keys: "mod+a", run: () => work.amend((now) => ({ ...now, picked: everything(count) })), whileWriting: false },
    { id: "none", title: t("Deselect all"), group: t("Pages"), keys: "escape", run: () => work.amend((now) => ({ ...now, picked: [] })), when: picked.length > 0 && !sort.drag },
    { id: "reverse", title: t("Reverse"), group: t("Pages"), run: () => arrange((now) => [...now].reverse()) },
  ]);

  /** "Page 5 goes after page 2", as people think of it: between the pages that stay. */
  const words = (() => {
    const { drag } = sort;
    if (!drag) return "";
    if (drag.to === placeAmong(keys, drag.keys) && isTogether(keys, drag.keys)) return plural(drag.keys.length, "Page {page} stays where it is", "{count} pages stay where they are", { page: Number(drag.keys[0]) + 1 });
    const rest = keys.filter((key) => !drag.keys.includes(key));
    const before = rest[drag.to - 1];
    if (before === undefined) return plural(drag.keys.length, "Page {page} goes to the front", "{count} pages go to the front", { page: Number(drag.keys[0]) + 1 });
    return plural(drag.keys.length, "Page {page} goes after page {before}", "{count} pages go after page {before}", { page: Number(drag.keys[0]) + 1, before: Number(before) + 1 });
  })();

  return (
    <Bench
      slug={slug}
      paper={paper}
      history={work}
      intake={intake}
      page={wide}
      options={
        <>
          <Group title="Move pages" hint="Drag a page to its new place. With the keyboard: Space picks it up, the arrow keys move it, Space puts it down.">
            <p id="sort-help" data-user-content="">
              {picked.length ? plural(picked.length, "{count} page is selected and moves when you drag it.", "{count} pages are selected and move together.") : t("Click several pages to move them together.")}
            </p>
          </Group>
          <Group title="Sort all pages">
            <div className="row even">
              <button type="button" className="btn" disabled={count < 2} onClick={() => arrange((now) => [...now].reverse())}>
                Reverse
              </button>
              <button type="button" className="btn" disabled={!changed} onClick={() => arrange(() => everything(count))}>
                Reset
              </button>
            </div>
          </Group>
          <Group title="Fronts and backs" hint="For a stack that was scanned on one side first and then on the other: puts each back behind its front.">
            <Check label="The backs begin with the last page" checked={backwards} onChange={(next) => work.set((now) => ({ ...now, backwards: next }))} />
            <button type="button" className="btn" disabled={count < 3} onClick={() => arrange((now) => interleaved(now, backwards))}>
              Interleave
            </button>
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
          blocked={paper.locked ? t("This file cannot be changed.") : changed ? undefined : t("Move a page first. Then there is something to save.")}
        />
      }
    >
      <LeftOver tool={slug} desk={desk} paper={paper} />
      <Stage paper={paper}>
        <Pages
          list={list}
          sort={sort}
          paper={paper}
          cells={order.map((page) => ({ key: `${page}`, page }))}
          help="sort-help"
          label={({ page }, index) => (page === index ? t("Page {page}", { page: page + 1 }) : t("Position {position}: page {page}", { position: index + 1, page: page + 1 }))}
          pressed={({ page }) => picked.includes(page)}
          onPress={({ page }, { range }) => {
            const places = pressed(picked.map((one) => order.indexOf(one)), order.indexOf(page), last.current === null ? null : order.indexOf(last.current), range);
            last.current = page;
            work.amend((now) => ({ ...now, picked: places.map((place) => order[place]) }));
          }}
          tone={({ page }) => (picked.includes(page) ? "on" : "")}
          foot={({ page }, index) => (
            <>
              <button type="button" className="icon-btn" disabled={index === 0} aria-label={t("Move page in position {position} earlier", { position: index + 1 })} title={t("Move page in position {position} earlier", { position: index + 1 })} onClick={() => step(index, -1)}>
                <ArrowLeft size={17} className="flips" aria-hidden="true" />
              </button>
              <span data-user-content="">
                <strong>{index + 1}</strong>
                {page === index ? null : <em>{t("was {page}", { page: page + 1 })}</em>}
              </span>
              <button type="button" className="icon-btn" disabled={index === count - 1} aria-label={t("Move page in position {position} later", { position: index + 1 })} title={t("Move page in position {position} later", { position: index + 1 })} onClick={() => step(index, 1)}>
                <ArrowRight size={17} className="flips" aria-hidden="true" />
              </button>
            </>
          )}
        />
        <Ghost sort={sort} label={words} total={count}>
          {sort.drag?.keys.slice(0, 2).map((key) => <Sheet key={key} paper={paper} page={Number(key)} />)}
        </Ghost>
      </Stage>
    </Bench>
  );
}
/** Whether these stand next to each other, without anything between them. */
export function isTogether(keys: readonly string[], some: readonly string[]): boolean {
  const from = keys.indexOf(some[0]);
  return some.every((key, index) => keys[from + index] === key);
}
