"use client";
import { X } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { Sheet } from "@/desk/Sheet";
import type { Paper } from "@/desk/store";
import { isStopped, runJob } from "@/desk/work";
import type { Info, Word } from "@/engine/info";
import type { Job } from "@/engine/jobs";
import { type Say, said, troubleOf } from "@/engine/say";
import { t } from "@/i18n";
import { cards } from "@/sample/about";
import { useLocale } from "@/use-locale";
import { Bench } from "../Bench";
import { Group } from "../fields";
import { type BodyProps, LeftOver, lightEnough, named, pagesWord, Stage, useOpenWork, usePdfIntake } from "../parts";
import { useResult } from "../result";
import { Slip } from "../Slip";
import { useBegun, useWork } from "../work";

type Card = Omit<Info, "packet">;
type State = { /** Null until the file has been read, and as long as nothing was changed. */ card: Card | null; name: string };
const slug = "edit-metadata";
const rows: { word: Word; label: string; placeholder: string; area?: boolean }[] = [
  { word: "title", label: "Title", placeholder: "Document title" },
  { word: "author", label: "Author", placeholder: "Author name" },
  { word: "subject", label: "Subject", placeholder: "What the document is about", area: true },
  { word: "keywords", label: "Keywords", placeholder: "Comma-separated, e.g. report, 2026, finance" },
  { word: "creator", label: "Creator", placeholder: "Application that created the original" },
  { word: "producer", label: "Producer", placeholder: "Application that produced the PDF" },
];
const empty: Card = { title: "", author: "", subject: "", keywords: "", creator: "", producer: "", created: null, modified: null, others: [] };

/** For the field of the browser, which takes the time of this place without its zone. */
function forField(time: number | null): string {
  if (time === null) return "";
  const date = new Date(time);
  const pad = (value: number, places = 2) => String(value).padStart(places, "0");
  return `${pad(date.getFullYear(), 4)}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
function fromField(value: string): number | null {
  const time = value ? new Date(value).getTime() : Number.NaN;
  return Number.isFinite(time) ? time : null;
}

/** What stands in the file now. */
function useStored(paper: Paper): { info?: Info; trouble?: Say } {
  const [read, setRead] = useState<{ id: string; info?: Info; trouble?: Say }>({ id: "" });
  const { id, name, sample, locked } = paper;
  useEffect(() => {
    if (sample || locked) return;
    const stop = new AbortController();
    runJob({ do: "read", file: id, name }, { signal: stop.signal, soon: true }).then(
      ({ info }) => setRead({ id, info }),
      (error) => {
        if (!isStopped(error)) setRead({ id, trouble: troubleOf(error) });
      },
    );
    return () => stop.abort();
  }, [id, name, sample, locked]);
  return sample ? { info: cards[sample] } : read.id === id ? read : {};
}

export default function InfoCard({ desk, paper }: BodyProps) {
  useLocale();
  const work = useWork<State>(slug, paper.id, desk, () => ({ card: null, name: "" }));
  const { name } = work.value;
  const begun = useBegun(paper);
  const intake = usePdfIntake();
  const { info: stored, trouble } = useStored(paper);
  const card = work.value.card ?? stored;
  const base = useId();
  // The first drawing happens on a server in another time zone, so times wait for the browser.
  const [here, setHere] = useState(false);
  useEffect(() => setHere(true), []);
  const plain = (one: Card | undefined) => one && JSON.stringify([...rows.map(({ word }) => one[word].trim()), forField(one.created), forField(one.modified), one.others.map((entry) => entry.name)]);
  const changed = Boolean(card && stored && (plain(card) !== plain(stored) || (stored.packet && work.value.card)));
  const job: Job | null = card && changed ? { do: "info", file: paper.id, name: paper.name, info: { title: card.title, author: card.author, subject: card.subject, keywords: card.keywords, creator: card.creator, producer: card.producer, created: card.created, modified: card.modified, others: card.others } } : null;
  const result = useResult(job, begun && paper.size <= lightEnough);
  const suggested = named(paper, "edited.pdf");
  useOpenWork(slug, paper.id, job, `${name || suggested}.pdf`, work.touched);
  const set = (change: Partial<Card>, label?: string) => {
    if (!card) return;
    work.set((now) => ({ ...now, card: { ...(now.card ?? card), ...change } }), label);
  };
  const shut = !card || Boolean(paper.locked);
  const dates = [
    { word: "created" as const, label: "Created" },
    { word: "modified" as const, label: "Modified" },
  ];

  return (
    <Bench
      slug={slug}
      paper={paper}
      history={work}
      intake={intake}
      options={
        <>
          <Group title="Everything at once" hint="Clear all takes out every entry on the card, also those that programs left there.">
            <div className="row even">
              <button type="button" className="btn" disabled={shut || !card || plain(card) === plain(empty)} onClick={() => set(empty)}>
                Clear all
              </button>
              <button type="button" className="btn" disabled={!changed} onClick={() => work.set((now) => ({ ...now, card: null }))}>
                Revert
              </button>
            </div>
          </Group>
          <Group title="What this does not do">
            <p className="hint">The card says who made the file and when. Words, pictures and comments on the pages stay as they are.</p>
            {stored?.packet ? <p className="hint">This file has a second copy of its card, written in XMP. It is taken out, so that no reader shows the old entries.</p> : null}
          </Group>
        </>
      }
      slip={
        <Slip
          tool={slug}
          before={{ pages: paper.pages.length, size: paper.size }}
          after={pagesWord(paper.pages.length)}
          result={result}
          name={name}
          suggested={suggested}
          onName={(next) => work.amend((now) => ({ ...now, name: next }))}
          ending="pdf"
          blocked={paper.locked ? t("This file cannot be changed.") : trouble ? said(trouble) : changed ? undefined : t("Change an entry first. Then there is something to save.")}
        />
      }
    >
      <LeftOver tool={slug} desk={desk} paper={paper} />
      <Stage paper={paper}>
        <div className="card-place">
          <div className="card-page" aria-hidden="true">
            <Sheet paper={paper} page={0} />
          </div>
          <form className="card" onSubmit={(event) => event.preventDefault()} aria-label={t("Document properties")}>
            {rows.map(({ word, label, placeholder, area }) => {
              const shared = {
                id: `${base}-${word}`,
                value: card?.[word] ?? "",
                placeholder: t(placeholder),
                disabled: shut,
                dir: "auto",
                maxLength: 4000,
                autoComplete: "off",
                onChange: (event: { target: { value: string } }) => set({ [word]: event.target.value }, word),
              } as const;
              return (
                <div key={word} className="card-row">
                  <label htmlFor={shared.id}>{label}</label>
                  {area ? <textarea rows={2} {...shared} /> : <input type="text" {...shared} />}
                </div>
              );
            })}
            {dates.map(({ word, label }) => (
              <div key={word} className="card-row">
                <label htmlFor={`${base}-${word}`}>{label}</label>
                <div className="card-date">
                  <input id={`${base}-${word}`} type="datetime-local" max="9999-12-31T23:59" value={here ? forField(card?.[word] ?? null) : ""} disabled={shut} onChange={(event) => set({ [word]: fromField(event.target.value) }, word)} />
                  <button type="button" className="btn small" disabled={shut} onClick={() => set({ [word]: Math.floor(Date.now() / 60_000) * 60_000 })}>
                    Now
                  </button>
                </div>
              </div>
            ))}
            {card?.others.map((entry) => (
              <div key={entry.name} className="card-row">
                <span className="card-label" data-user-content="">
                  {entry.name}
                </span>
                <div className="card-date">
                  <span data-user-content="">{entry.value}</span>
                  <button type="button" className="icon-btn" disabled={shut} aria-label={t("Remove {name}", { name: entry.name })} title={t("Remove {name}", { name: entry.name })} onClick={() => set({ others: card.others.filter((one) => one.name !== entry.name) })}>
                    <X size={17} aria-hidden="true" />
                  </button>
                </div>
              </div>
            ))}
          </form>
        </div>
      </Stage>
    </Bench>
  );
}
