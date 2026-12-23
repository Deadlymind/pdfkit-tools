"use client";
import { ClipboardCopy } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { shareOf } from "@/desk/Pages";
import { readPages } from "@/desk/reading";
import { Sheet } from "@/desk/Sheet";
import type { Paper } from "@/desk/desk";
import { usual } from "@/engine/impose";
import { formatPageSelection } from "@/engine/ranges";
import { wordCount } from "@/engine/reading";
import { type Say, said, troubleOf } from "@/engine/say";
import { type PageText, textsOf, type TextOptions, whole } from "@/engine/texts";
import { plural, t } from "@/i18n";
import { copy, useCommands } from "@/kit";
import { samplePages } from "@/sample/pieces";
import { useLocale } from "@/use-locale";
import { Bench } from "../Bench";
import { Check, Group } from "../fields";
import { type BodyProps, named, Stage, usePageWidth, usePdfIntake } from "../parts";
import { useMaking } from "../result";
import { Slip } from "../Slip";
import { useWork } from "../work";
import { Order } from "./Order";

type State = TextOptions & { /** Writes "Page 3" before the text of each page. */ numbers: boolean; name: string };
const slug = "pdf-to-text";

function usePages(paper: Paper): { pages: PageText[]; trouble?: Say } {
  const [read, setRead] = useState<{ id: string; pages: PageText[]; trouble?: Say }>({ id: "", pages: [] });
  const drawn = useMemo(() => (paper.sample ? samplePages(paper.sample) : []), [paper.sample]);
  useEffect(() => {
    if (paper.sample || paper.locked === "open") return;
    const stop = new AbortController();
    readPages(paper, stop.signal, (pages) => setRead({ id: paper.id, pages })).catch((error) => {
      if (!stop.signal.aborted) setRead((before) => ({ id: paper.id, pages: before.id === paper.id ? before.pages : [], trouble: troubleOf(error) }));
    });
    return () => stop.abort();
  }, [paper]);
  return paper.sample ? { pages: drawn } : read.id === paper.id ? read : { pages: [] };
}

export default function TextOf({ desk, paper }: BodyProps) {
  useLocale();
  const count = paper.pages.length;
  const work = useWork<State>(slug, paper.id, desk, (last) => ({ paragraphs: true, hyphens: true, heads: false, numbers: false, ...last, name: "" }));
  const { name, numbers } = work.value;
  const intake = usePdfIntake();
  const wide = usePageWidth(slug, desk, 230, 150, 420);
  const { pages, trouble } = usePages(paper);
  const [lit, setLit] = useState<string | null>(null);
  const reading = pages.length < count && !trouble;
  const { paragraphs, hyphens, heads } = work.value;
  const texts = useMemo(() => textsOf(pages, { paragraphs, hyphens, heads }), [pages, paragraphs, hyphens, heads]);
  const text = whole(texts, numbers ? (page) => t("Page {page}", { page: page + 1 }) : undefined);
  const words = useMemo(() => wordCount(whole(texts)), [texts]);
  const silent = pages.flatMap(({ blocks }, page) => (blocks.length ? [] : [page]));
  const result = useMaking(text.trim() && !reading ? text : "", async () => ({ files: [{ bytes: new TextEncoder().encode(text), pages: count }], notes: [] }), true);
  const suggested = named(paper, "text.txt");
  const set = (change: Partial<State>) => work.set((now) => ({ ...now, ...change }));
  const copyAll = () => void copy(text);
  useCommands([{ id: "copy-text", title: t("Copy the text"), group: t("File"), run: copyAll, when: Boolean(words) }]);
  const base = usual(paper.pages);

  return (
    <Bench
      slug={slug}
      paper={paper}
      history={work}
      intake={intake}
      page={wide}
      options={
        <>
          <Group title="Tidy the text">
            <Check label="Join the lines of a paragraph" checked={paragraphs} onChange={(next) => set({ paragraphs: next })} />
            <Check label="Join words divided at the end of a line" checked={hyphens} disabled={!paragraphs} onChange={(next) => set({ hyphens: next })} />
            <Check label="Leave out repeated headers and page numbers" checked={heads} hint="Only lines that come back at the top or at the foot of many pages." onChange={(next) => set({ heads: next })} />
            <Check label="Write the page number before each page" checked={numbers} onChange={(next) => set({ numbers: next })} />
          </Group>
          <button type="button" className="btn" disabled={!words} onClick={copyAll}>
            <ClipboardCopy size={18} aria-hidden="true" />
            Copy the text
          </button>
          {silent.length && !reading ? (
            <p className="hint" data-user-content="">
              {plural(silent.length, "Page {pages} holds no text. If it is a scan, its words are part of the picture.", "Pages {pages} hold no text. If they are scans, their words are part of the pictures.", { pages: formatPageSelection(silent) })}
            </p>
          ) : null}
        </>
      }
      slip={
        <Slip
          tool={slug}
          before={{ pages: count, size: paper.size }}
          after={plural(words, "{count} word", "{count} words")}
          result={result}
          name={name}
          suggested={suggested}
          onName={(next) => work.amend((now) => ({ ...now, name: next }))}
          ending="txt"
          blocked={paper.locked === "open" ? t("Open the file with its password first.") : trouble ? said(trouble) : reading ? t("Reading page {page} of {total}…", { page: pages.length + 1, total: count }) : words ? undefined : t("There is no text in this file.")}
        />
      }
    >
      <Stage paper={paper} reads>
        <ol className="texts">
          {paper.pages.map((look, page) => (
            <li key={page}>
              <div className="text-page">
                <span className="page-fit" style={{ inlineSize: `${shareOf(look, base, false) * 100}%` }}>
                  <Sheet paper={paper} page={page}>
                    <Order look={look} page={pages[page]} texts={texts[page]} lit={lit} at={page} />
                  </Sheet>
                </span>
                <span className="strip-number" data-user-content="">
                  {t("Page {page}", { page: page + 1 })}
                </span>
              </div>
              <div className="text-blocks" data-user-content="" dir="auto">
                {(texts[page] ?? []).map((block, index) =>
                  block ? (
                    <p key={index} dir="auto" data-lit={lit === `${page} ${index}` || undefined} onPointerEnter={() => setLit(`${page} ${index}`)} onPointerLeave={() => setLit(null)}>
                      <span className="text-number" aria-hidden="true">
                        {index + 1}
                      </span>
                      {block}
                    </p>
                  ) : null,
                )}
                {pages[page] && !pages[page].blocks.length ? <p className="hint">{t("No text on this page.")}</p> : null}
              </div>
            </li>
          ))}
        </ol>
      </Stage>
    </Bench>
  );
}
