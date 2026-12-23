"use client";
import { ScanSearch } from "lucide-react";
import { type CSSProperties, type KeyboardEvent, type PointerEvent, useEffect, useRef, useState } from "react";
import { shareOf } from "@/desk/Pages";
import { paintPage } from "@/desk/pdfjs";
import { Marks, Sheet } from "@/desk/Sheet";
import type { Look, Paper } from "@/desk/store";
import { isStopped } from "@/desk/work";
import type { Size } from "@/engine/frame";
import { usual } from "@/engine/impose";
import { inkOf, type Shares } from "@/engine/ink";
import type { Job } from "@/engine/jobs";
import { formatPageSelection } from "@/engine/ranges";
import { said, Trouble, troubleOf } from "@/engine/say";
import { plural, t } from "@/i18n";
import { toast } from "@/kit";
import { useLocale } from "@/use-locale";
import { Bench } from "../Bench";
import { Check, Choices, Count, Group, Slider } from "../fields";
import { boxOf, framesFor, type Inset, kept, none, pulled, type Same, type SideName, sides } from "../frames";
import { type BodyProps, LeftOver, lightEnough, named, pagesWord, Stage, useOpenWork, usePdfIntake } from "../parts";
import { useResult } from "../result";
import { Slip } from "../Slip";
import { useBegun, useWork } from "../work";

type State = {
  same: Same;
  /** Drawn by hand: for all pages, for right-hand and left-hand pages, and for single ones. */
  all: Inset;
  two: [Inset, Inset];
  each: Record<number, Inset>;
  /** The ink of every page, when the margins are to be found. It is gone as soon as somebody moves the frame. */
  inks: (Shares | null)[] | null;
  /** Points of white that stay around the ink. */
  white: number;
  hide: boolean;
  /** The page that is shown large. */
  at: number;
  name: string;
};
const slug = "crop-pdf";
const mm = (points: number) => (points / 72) * 25.4;
const points = (millimetres: number) => (millimetres / 25.4) * 72;
const sideNames: Record<SideName, string> = { left: "Left", top: "Top", right: "Right", bottom: "Bottom" };
const handles: { edges: SideName[]; name: string; at: string }[] = [
  { edges: ["left", "top"], name: "Upper left corner", at: "nw" },
  { edges: ["top"], name: "Upper edge", at: "n" },
  { edges: ["right", "top"], name: "Upper right corner", at: "ne" },
  { edges: ["right"], name: "Right edge", at: "e" },
  { edges: ["right", "bottom"], name: "Lower right corner", at: "se" },
  { edges: ["bottom"], name: "Lower edge", at: "s" },
  { edges: ["left", "bottom"], name: "Lower left corner", at: "sw" },
  { edges: ["left"], name: "Left edge", at: "w" },
];

function framesOf({ same, all, two, each, inks, white }: Pick<State, "same" | "all" | "two" | "each" | "inks" | "white">, pages: readonly Size[]): Inset[] {
  const found = inks ? framesFor(inks, pages, same, white) : pages.map((_, page) => (same === "all" ? all : same === "sides" ? two[page % 2] : (each[page] ?? none)));
  return found.map((one, page) => kept(one, pages[page]));
}

async function inksOf(paper: Paper, signal: AbortSignal, tell: (page: number) => void): Promise<(Shares | null)[]> {
  const inks: (Shares | null)[] = [];
  for (let page = 0; page < paper.pages.length; page += 1) {
    if (signal.aborted) throw new DOMException("Nobody waits for this any more.", "AbortError");
    tell(page);
    // Fine enough for a thin line, small enough for hundreds of pages.
    const { width, height } = paper.pages[page];
    const { canvas } = await paintPage(paper.id, page, { scale: Math.min(1.5, 1100 / Math.max(width, height)), signal });
    const brush = canvas.getContext("2d", { willReadFrequently: true });
    if (!brush) throw new Trouble("Your browser could not prepare the image.");
    inks.push(inkOf(brush.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height) ?? null);
    canvas.width = 0;
  }
  return inks;
}

export default function Crop({ desk, paper }: BodyProps) {
  useLocale();
  const { pages } = paper;
  const count = pages.length;
  const work = useWork<State>(slug, paper.id, desk, (last) => ({ same: "all", all: paper.sample === "book" ? { left: 36, top: 36, right: 36, bottom: 36 } : none, two: [none, none], each: {}, inks: null, white: last?.white ?? 9, hide: last?.hide ?? false, at: 0, name: "" }));
  const { same, inks, white, hide, name } = work.value;
  const at = Math.min(work.value.at, count - 1);
  const begun = useBegun(paper);
  const intake = usePdfIntake();
  const [looking, setLooking] = useState<number | null>(null);
  const stop = useRef<AbortController | null>(null);
  useEffect(() => () => stop.current?.abort(), []);
  const [held, setHeld] = useState<Inset | null>(null);
  const insets = framesOf(work.value, pages);
  if (held) insets.forEach((_, page) => (page === at || same === "all" || (same === "sides" && page % 2 === at % 2)) && (insets[page] = kept(held, pages[page])));
  const frames = pages.map((page, index) => boxOf(insets[index], page));
  const cut = frames.filter(Boolean).length;
  const job: Job | null = cut && !held ? { do: "crop", file: paper.id, name: paper.name, look: { frames, hide } } : null;
  const result = useResult(job, begun && paper.size <= lightEnough);
  const suggested = named(paper, "cropped.pdf");
  useOpenWork(slug, paper.id, job, `${name || suggested}.pdf`, work.touched);
  const look = pages[at];
  const inset = insets[at] ?? none;

  /** Writes down a frame for the page that is shown, and for those that go with it. */
  const put = (next: Inset, label?: string) =>
    work.set((now) => {
      // What was found stays where nobody touched it.
      const before = framesOf(now, pages);
      const each = now.inks && now.same === "each" ? Object.fromEntries(before.map((one, page) => [page, one])) : now.each;
      return {
        ...now,
        inks: null,
        all: now.same === "all" ? next : now.all,
        two: now.same === "sides" ? (now.two.map((_, side) => (side === at % 2 ? next : (before[side] ?? none))) as [Inset, Inset]) : now.two,
        each: now.same === "each" ? { ...each, [at]: next } : each,
      };
    }, label);
  const change = (next: Same) =>
    work.set((now) => {
      // The frame that is seen stays: it is only taken for other pages than before.
      const seen = framesOf(now, pages);
      return { ...now, same: next, all: seen[at] ?? none, two: [seen[at % 2 ? 0 : at] ?? none, seen[at % 2 ? at : 1] ?? seen[at] ?? none], each: Object.fromEntries(seen.map((one, page) => [page, one])) };
    });

  const find = async () => {
    stop.current?.abort();
    const mine = new AbortController();
    stop.current = mine;
    setLooking(0);
    try {
      const found = await inksOf(paper, mine.signal, setLooking);
      if (!found.some(Boolean)) toast(t("These pages are empty. There is no margin to find."), { id: "margins" });
      else {
        work.set((now) => ({ ...now, inks: found }));
        const margins = framesFor(found, pages, same, white);
        if (margins.every((one, page) => !boxOf(one, pages[page]))) toast(t("There is no white margin to cut off."), { id: "margins" });
      }
    } catch (error) {
      if (!isStopped(error)) toast.error(said(troubleOf(error)));
    }
    if (stop.current === mine) setLooking(null);
  };
  const box = look && { width: look.width - inset.left - inset.right, height: look.height - inset.top - inset.bottom };

  return (
    <Bench
      slug={slug}
      paper={paper}
      history={work}
      intake={intake}
      options={
        <>
          <Group title="White margins" hint={looking === null ? "Looks at every page and puts the frame around what is on it." : <span data-user-content="">{t("Looking at page {page} of {total}…", { page: looking + 1, total: count })}</span>}>
            <button type="button" className="btn" disabled={looking !== null} onClick={() => void find()}>
              <ScanSearch size={18} aria-hidden="true" />
              Find white margins
            </button>
            <Slider label="White that stays" value={Math.round(mm(white))} min={0} max={30} unit="mm" disabled={!inks} onChange={(next) => work.set((now) => ({ ...now, white: points(next) }), "white")} />
          </Group>
          <Group title="One frame for">
            <Choices
              label="One frame for"
              value={same}
              choices={[
                { value: "all", label: "All pages" },
                { value: "sides", label: "Left and right pages" },
                { value: "each", label: "Every page" },
              ]}
              onChange={change}
            />
          </Group>
          <Group title={<span data-user-content="">{t("Cut off on page {page}", { page: at + 1 })}</span>}>
            <div className="edges">
              {sides.map((side) => (
                <Count key={side} label={sideNames[side]} value={Math.round(mm(inset[side]) * 10) / 10} min={0} max={Math.max(0, Math.floor(mm(side === "left" || side === "right" ? (look?.width ?? 0) : (look?.height ?? 0))))} step={0.5} unit="mm" onChange={(next) => put({ ...inset, [side]: points(next) }, `edge-${side}`)} />
              ))}
            </div>
            <button type="button" className="btn quiet" disabled={!cut} onClick={() => work.set((now) => ({ ...now, inks: null, all: none, two: [none, none], each: {} }))}>
              Take the frame away
            </button>
          </Group>
          <Group title="What lies outside">
            <Check label="Only hide it" checked={hide} hint={hide ? "The part outside stays in the file, and anybody can bring it back." : "It is taken out of the file, so that nobody can bring it back."} onChange={(next) => work.set((now) => ({ ...now, hide: next }))} />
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
          blocked={paper.locked ? t("This file cannot be changed.") : cut ? undefined : t("Draw a frame first, or let the white margins be found.")}
        >
          {result.made?.unsure?.length && !hide ? (
            <p className="slip-note" data-user-content="">
              {plural(result.made.unsure.length, "Page {pages} could only be cut by painting it as a picture. Its text can no longer be selected.", "Pages {pages} could only be cut by painting them as pictures. Their text can no longer be selected.", { pages: formatPageSelection(result.made.unsure) })}
            </p>
          ) : null}
        </Slip>
      }
    >
      <LeftOver tool={slug} desk={desk} paper={paper} />
      <Stage paper={paper}>
        {look && box ? (
          <div className="cropping">
            <Framed paper={paper} page={at} look={look} inset={inset} onHold={setHeld} onPut={put} />
            <p className="cropped-size" data-user-content="">
              {t("Page {page}: {width} × {height} mm", { page: at + 1, width: Math.round(mm(box.width)), height: Math.round(mm(box.height)) })}
            </p>
          </div>
        ) : null}
        <Strip paper={paper} insets={insets} at={at} onShow={(page) => work.amend((now) => ({ ...now, at: page }))} />
      </Stage>
    </Bench>
  );
}

/** What is cut off, in red pencil and out of the light. */
function Outside({ look, inset: { left, top, right, bottom } }: { look: Look; inset: Inset }) {
  const [w, h] = [look.width - left - right, look.height - top - bottom];
  return (
    <Marks look={look} className="outside">
      <path className="shade" fillRule="evenodd" d={`M0 0H${look.width}V${look.height}H0zM${left} ${top}h${w}v${h}h${-w}z`} />
      <path className="edge" d={`M${left} ${top}h${w}v${h}h${-w}z`} />
    </Marks>
  );
}

function Framed({ paper, page, look, inset, onHold, onPut }: { paper: Paper; page: number; look: Look; inset: Inset; onHold: (inset: Inset | null) => void; onPut: (inset: Inset, label?: string) => void }) {
  const area = useRef<HTMLDivElement>(null);
  const pull = (edges: readonly SideName[]) => (event: PointerEvent<HTMLElement>) => {
    const box = area.current?.getBoundingClientRect();
    if (!box || event.button !== 0) return;
    event.preventDefault();
    const target = event.currentTarget;
    target.focus();
    target.setPointerCapture(event.pointerId);
    const from = { x: event.clientX, y: event.clientY };
    const start = inset;
    let now: Inset | null = null;
    const move = (one: globalThis.PointerEvent) => {
      now = pulled(start, edges, ((one.clientX - from.x) / box.width) * look.width, ((one.clientY - from.y) / box.height) * look.height, look);
      onHold(now);
    };
    const end = (done: boolean) => {
      target.removeEventListener("pointermove", move);
      target.removeEventListener("pointerup", up);
      target.removeEventListener("pointercancel", lost);
      onHold(null);
      if (done && now) onPut(now);
    };
    const up = () => end(true);
    const lost = () => end(false);
    target.addEventListener("pointermove", move);
    target.addEventListener("pointerup", up);
    target.addEventListener("pointercancel", lost);
  };
  const key = (edges: readonly SideName[]) => (event: KeyboardEvent) => {
    const step = event.shiftKey ? 14.4 : 1.44;
    const ways: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    const way = ways[event.key];
    if (!way) return;
    event.preventDefault();
    event.stopPropagation();
    onPut(pulled(inset, edges, way[0], way[1], look), `pull-${edges.join("-")}`);
  };
  const share = (value: number, whole: number) => `${(value / whole) * 100}%`;
  return (
    <div className="crop-page" style={{ "--wide": look.width / look.height } as CSSProperties}>
      <div ref={area} className="crop-area">
        <Sheet paper={paper} page={page}>
          <Outside look={look} inset={inset} />
        </Sheet>
        <div className="crop-frame" style={{ left: share(inset.left, look.width), right: share(inset.right, look.width), top: share(inset.top, look.height), bottom: share(inset.bottom, look.height) }}>
          <button type="button" className="crop-body" aria-label={t("Move the frame")} title={t("Move the frame")} onPointerDown={pull([])} onKeyDown={key([])} />
          {handles.map(({ edges, name, at }) => (
            <button key={at} type="button" className={`crop-handle ${at}`} aria-label={t(name)} title={t(name)} onPointerDown={pull(edges)} onKeyDown={key(edges)} />
          ))}
        </div>
      </div>
    </div>
  );
}

function Strip({ paper, insets, at, onShow }: { paper: Paper; insets: readonly Inset[]; at: number; onShow: (page: number) => void }) {
  const base = usual(paper.pages);
  if (paper.pages.length < 2) return null;
  return (
    <ol className="strip" aria-label={t("All pages")}>
      {paper.pages.map((look, page) => (
        <li key={page}>
          <button type="button" aria-current={page === at || undefined} aria-label={t("Show page {page}", { page: page + 1 })} onClick={() => onShow(page)}>
            <span className="page-fit" style={{ inlineSize: `${shareOf(look, base, false) * 100}%` }}>
              <Sheet paper={paper} page={page}>
                <Outside look={look} inset={insets[page]} />
              </Sheet>
            </span>
            <span className="strip-number" data-user-content="">
              {page + 1}
            </span>
          </button>
        </li>
      ))}
    </ol>
  );
}
