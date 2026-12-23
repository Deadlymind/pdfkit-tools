"use client";
// The first thing people see: a PDF lies on the desk with its pages spread out, beside it the tools that fit it, and
// each one shows on the pages what it would do. The pages can be sorted right here.
import { FolderOpen } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type CSSProperties, useEffect, useRef, useState } from "react";
import { insetOf, none } from "@/bench/frames";
import { PasswordForm, pdfs } from "@/bench/parts";
import { Crossed } from "@/bench/tools/Crossed";
import { Order } from "@/bench/tools/Order";
import { pagesAndSize, Tray } from "@/bench/Tray";
import { layDown, layPictures } from "@/bench/work";
import { type Facts, factOf, factsOf, sampleFacts } from "@/desk/facts";
import { looks as faceLooks } from "@/desk/letters";
import { isPdf, pictureEndings } from "@/desk/open";
import { Ghost } from "@/desk/Pages";
import { Marks, Sheet } from "@/desk/Sheet";
import { movedTo, useSort } from "@/desk/sort";
import { type Paper, samples, sampleSeal, together, workOf } from "@/desk/desk";
import { deskNow, keepWork, onDesk, putAway, useDesk } from "@/desk/store";
import { widthOf as letters } from "@/engine/widths";
import { textsOf } from "@/engine/texts";
import { plural, t } from "@/i18n";
import { readableSize, toast, useCommands, useIntake } from "@/kit";
import { pathOf, toolOf, type ToolSlug } from "@/tools/list";
import { Pictogram } from "@/tools/Pictogram";
import { useLocale } from "@/use-locale";
import { actOf, type Pose, shown, widthOf } from "./acts";

/** Those with something to say about the file come first, in this order. */
const telling: readonly ToolSlug[] = ["rotate-pdf", "split-pdf", "booklet-pdf", "crop-pdf", "pdf-to-text", "edit-metadata"];
const always: readonly ToolSlug[] = ["merge-pdf", "split-pdf", "text-watermark", "organize-pdf", "extract-pages", "delete-pages", "add-page-numbers", "pdf-to-image"];
const readers: readonly ToolSlug[] = ["pdf-to-image", "pdf-to-text"];
/** They have nothing to do in a file with one page. */
const several: readonly ToolSlug[] = ["split-pdf", "organize-pdf", "extract-pages", "delete-pages", "booklet-pdf"];
const most = 8;

function useFacts(paper: Paper): Facts | undefined {
  const [found, setFound] = useState<{ id: string; facts: Facts } | null>(null);
  useEffect(() => {
    if (paper.sample || paper.locked === "open" || !paper.pages.length) return;
    const stop = new AbortController();
    const start = () => void factsOf(paper, stop.signal).then((facts) => !stop.signal.aborted && setFound({ id: paper.id, facts }), () => undefined);
    const timer = setTimeout(start, 300);
    return () => {
      clearTimeout(timer);
      stop.abort();
    };
  }, [paper]);
  return paper.sample === "book" ? sampleFacts : found?.id === paper.id ? found.facts : undefined;
}

/** Lets a tool begin with what the home page has shown. What somebody did there before is left alone. */
function hand(tool: ToolSlug, paper: Paper, facts: Facts | undefined, order: readonly number[] | null): void {
  const { pages } = paper;
  if (tool === "organize-pdf" && order) return keepWork(tool, paper.id, { order: pages.map((_, page) => order[page] ?? page), picked: [], backwards: true, name: "" });
  if (workOf(deskNow(), tool, paper.id) !== undefined) return;
  if (tool === "rotate-pdf" && facts?.whole && facts.sideways.length) {
    const turns = pages.map((_, page) => {
      const turn = facts.sideways.find((one) => one.page === page)?.turn ?? 0;
      return turn > 180 ? turn - 360 : turn;
    });
    keepWork(tool, paper.id, { turns, picked: [], name: "" });
  }
  if (tool === "split-pdf" && (paper.chapters?.length ?? 0) > 1) keepWork(tool, paper.id, { mode: "chapters", text: `1-${pages.length}`, size: 2, name: "" });
  if (tool === "crop-pdf" && facts?.ink) keepWork(tool, paper.id, { same: "all", all: insetOf(facts.ink, pages[0], 9), two: [none, none], each: {}, inks: null, white: 9, hide: false, at: 0, name: "" });
}

export function Desk() {
  useLocale();
  const desk = useDesk();
  const paper = onDesk(desk);
  const facts = useFacts(paper);
  const router = useRouter();
  const [pointed, setPointed] = useState<ToolSlug | null>(null);
  const [sorted, setSorted] = useState<{ id: string; order: number[] } | null>(null);
  const count = Math.min(shown, paper.pages.length);
  const order = sorted?.id === paper.id ? sorted.order : null;
  const list = useRef<HTMLOListElement>(null);

  const intake = useIntake({
    accept: `${pdfs},${pictureEndings}`,
    multiple: true,
    dropText: t("Drop a PDF or pictures here"),
    onFiles: (files) => {
      const documents = files.filter(isPdf);
      const others = files.length - documents.length;
      if (documents.length) {
        void layDown(documents);
        if (others) toast(plural(others, "{count} picture was left out", "{count} pictures were left out"), { description: t("Open pictures without a PDF, and each of them becomes a page.") });
        return;
      }
      void layPictures(files).then((good) => good && router.push(pathOf("jpg-to-pdf")));
    },
  });
  useCommands([{ id: "open", title: t("Open a PDF"), group: t("File"), keys: "mod+o", run: intake.pick }]);

  const telled = new Map(telling.map((tool) => [tool, factOf(tool, paper, facts)]));
  // Whoever opens several files at once most likely wants one of them.
  const group = together(desk, paper);
  const puts = group.length > 1 ? plural(group.length, "Puts your {count} file together", "Puts your {count} files together") : undefined;
  const all = new Set<ToolSlug>([...(puts ? ["merge-pdf" as const] : []), ...telling.filter((tool) => telled.get(tool)), ...always, ...telling]);
  const suited = [...all].filter((tool) => paper.pages.length > 1 || !several.includes(tool));
  // Pages that were sorted right here have to have somewhere to go.
  const fitting = paper.locked ? readers : (order ? ["organize-pdf" as const, ...suited.filter((tool) => tool !== "organize-pdf")] : suited).slice(0, most);
  const tool = pointed && fitting.includes(pointed) ? pointed : order ? "organize-pdf" : (fitting[0] ?? null);
  const own = tool === "organize-pdf" && order !== null;
  const act = actOf(own ? null : tool, paper.pages, { sideways: facts?.sideways ?? [], chapters: (paper.chapters ?? []).map(({ page }) => page) });
  const now = order ?? paper.pages.slice(0, count).map((_, page) => page);
  /** Pages in the order in which they lie there. */
  const lying = own ? now : now.map((_, page) => page);
  const guest = group.find(({ id }) => id !== paper.id) ?? samples.letter;
  const sort = useSort({
    list,
    keys: lying.map(String),
    onMove: (keys, to) => {
      const next = movedTo(lying, String, keys, to);
      setSorted(next.every((page, index) => page === index) ? null : { id: paper.id, order: next });
      setPointed("organize-pdf");
    },
  });

  useEffect(() => putAway, []);

  // On a phone there is nothing to point with: the tool in the middle of the window is the one that shows itself.
  const links = useRef<HTMLUListElement>(null);
  useEffect(() => {
    const box = links.current;
    if (!box || !window.matchMedia("(max-width: 900px)").matches) return;
    const sight = new IntersectionObserver(
      (entries) => {
        for (const { isIntersecting, target } of entries) if (isIntersecting) setPointed((target as HTMLElement).dataset.tool as ToolSlug);
      },
      { rootMargin: "-62% 0px -30% 0px" },
    );
    for (const link of box.children) sight.observe(link);
    return () => sight.disconnect();
  }, [paper.id, fitting.length]);

  const pose = (one: Pose, look: { width: number; height: number }): CSSProperties => ({
    inlineSize: `${widthOf(look) * one.scale}cqw`,
    transform: `translate(calc(${one.x}cqw - 50%), calc(${one.y}cqw - 50%)) rotate(${one.turn}deg)`,
    zIndex: one.z ?? 1,
  });
  const moving = sort.drag && Number(sort.drag.keys[0]);

  return (
    <section className="desk" aria-label={t("Your PDF")}>
      {intake.field}
      <div className="desk-head">
        <div>
          <h1>Put a PDF on the desk</h1>
          <p>Its pages spread out, and every tool shows what it would do with them. The file stays on this device.</p>
        </div>
        <div className="desk-open">
          <button type="button" className="btn main large" onClick={intake.pick}>
            <FolderOpen size={21} aria-hidden="true" />
            Open a PDF
          </button>
          <p>or drop it anywhere</p>
        </div>
      </div>
      <div className="desk-field">
        <div className="mat">
          {paper.locked === "open" ? (
            <PasswordForm key={paper.id} paper={paper} />
          ) : (
            <div className="mat-area" dir="ltr">
              <ol ref={list} aria-label={t("The first pages of the file")} onPointerDown={sort.onPointerDown} onKeyDown={sort.onKeyDown}>
                {lying.map((page, index) => {
                  const one = act.poses[index] ?? act.poses[0];
                  const look = paper.pages[page];
                  if (!one || !look) return null;
                  return (
                    <li key={page} data-key={page} className={`lying${one.dim ? " dim" : ""}${one.mark === "gone" ? " gone" : ""}`} data-moving={sort.drag?.keys.includes(String(page)) || undefined} style={pose(one, look)}>
                      <Sheet paper={paper} page={page}>
                        <Mark kind={one.mark} look={look} page={page} facts={facts} />
                      </Sheet>
                      <button type="button" className="cover" data-grip="" aria-label={t("Page {page}: drag it to another place", { page: page + 1 })} data-user-content="" />
                    </li>
                  );
                })}
                {sort.gap ? <li className="gap" aria-hidden="true" style={{ insetBlockStart: sort.gap.y, left: sort.gap.x, blockSize: sort.gap.height }} /> : null}
              </ol>
              {act.guest?.slice(0, guest.pages.length).map((one, index) => (
                <span key={index} className="lying guest" style={pose(one, guest.pages[index])} aria-hidden="true">
                  <Sheet paper={guest} page={index} />
                </span>
              ))}
              {act.lines?.map(({ x, from, to }, index) => <span key={`${tool} ${index}`} className="pencil" aria-hidden="true" style={{ left: `${x}cqw`, top: `${from}cqw`, height: `${to - from}cqw` }} />)}
            </div>
          )}
          <div className="mat-name">
            <Tray paper={paper} onPick={intake.pick} />
            {paper.sample ? <em>Sample</em> : null}
            <span data-user-content="">{paper.pages.length ? pagesAndSize(paper.pages.length, paper.size) : readableSize(paper.size)}</span>
            {paper.pages.length > shown ? <span data-user-content="">{t("The first {count} are shown.", { count: shown })}</span> : null}
          </div>
        </div>
        <div className="fitting">
          <h2>{paper.locked ? "What works with this file" : "What fits this file"}</h2>
          {paper.locked && paper.locked !== "open" ? <p className="hint">{paper.locked === "hurt" ? "It is damaged and cannot be changed, but its pages can still be read." : "It is protected against changes, but its pages can still be read."}</p> : null}
          <ul ref={links}>
            {fitting.map((slug) => {
              const one = toolOf(slug);
              const fact = slug === "organize-pdf" && order ? t("Sorted on the desk, ready to be saved") : slug === "merge-pdf" && puts ? puts : (telled.get(slug) ?? factOf(slug, paper, facts));
              return (
                <li key={slug} data-tool={slug}>
                  <Link
                    href={pathOf(slug)}
                    prefetch={false}
                    data-on={slug === tool || undefined}
                    onPointerEnter={(event) => event.pointerType === "mouse" && setPointed(slug)}
                    onFocus={() => setPointed(slug)}
                    onClick={() => hand(slug, paper, facts, order)}
                  >
                    <Pictogram tool={slug} size={38} />
                    <span>
                      <strong>{one?.name}</strong>
                      <small data-user-content={fact ? "" : undefined}>{fact ?? one?.tagline}</small>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
      <Ghost sort={sort} total={count} label={moving === null ? "" : t("Page {page} moves to place {position}", { page: moving + 1, position: (sort.drag?.to ?? 0) + 1 })}>
        {moving === null ? null : <Sheet paper={paper} page={moving} />}
      </Ghost>
    </section>
  );
}

/** What a tool leaves on a page. */
function Mark({ kind, look, page, facts }: { kind: Pose["mark"]; look: { width: number; height: number }; page: number; facts: Facts | undefined }) {
  const { width: w, height: h } = look;
  const unit = Math.min(w, h);
  switch (kind) {
    case "gone":
      return <Crossed look={look} />;
    case "picked":
      return (
        <Marks look={look} className="picked">
          <rect x={0} y={0} width={w} height={h} strokeWidth={unit * 0.03} />
        </Marks>
      );
    case "number":
      return (
        <Marks look={look} className="numbered">
          <circle cx={w / 2} cy={h - unit * 0.12} r={unit * 0.085} strokeWidth={unit * 0.014} />
          <text x={w / 2} y={h - unit * 0.12 + unit * 0.035} fontSize={unit * 0.1} textAnchor="middle">
            {page + 1}
          </text>
        </Marks>
      );
    case "stamp": {
      const text = t("CONFIDENTIAL");
      const size = Math.min(unit * 0.19, (unit * 1.05) / Math.max(1, letters(text, "helvetica-bold")));
      return (
        <Marks look={look} className="stamped">
          <text x={w / 2} y={h / 2} fontSize={size} textAnchor="middle" fontFamily={faceLooks["helvetica-bold"].family} fontWeight={700} transform={`rotate(-45 ${w / 2} ${h / 2})`}>
            {text}
          </text>
        </Marks>
      );
    }
    case "seal":
      return (
        <Marks look={look}>
          <image href={`${sampleSeal.id}?look=new`} x={w * 0.62} y={h - w * 0.4} width={w * 0.32} height={w * 0.32} transform={`rotate(-8 ${w * 0.78} ${h - w * 0.24})`} />
        </Marks>
      );
    case "crop": {
      if (!facts?.ink) return null;
      const { left, top, right, bottom } = insetOf(facts.ink, look, 9);
      return (
        <Marks look={look} className="outside">
          <path className="shade" fillRule="evenodd" d={`M0 0H${w}V${h}H0zM${left} ${top}H${w - right}V${h - bottom}H${left}z`} />
          <path className="edge" d={`M${left} ${top}H${w - right}V${h - bottom}H${left}z`} />
        </Marks>
      );
    }
    case "order":
      return facts?.second ? <Order look={look} page={facts.second} texts={textsOf([facts.second], { paragraphs: true, hyphens: true, heads: false })[0]} at={page} /> : null;
    default:
      return null;
  }
}
