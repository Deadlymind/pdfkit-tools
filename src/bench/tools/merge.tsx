"use client";
import { ArrowDown, ArrowUp, FilePlus2, GripVertical, X } from "lucide-react";
import Link from "next/link";
import { useRef } from "react";
import { openAll, paperFrom } from "@/desk/open";
import { Gap, Ghost } from "@/desk/Pages";
import { useFlip } from "@/desk/flip";
import { Sheet } from "@/desk/Sheet";
import { movedTo, placeAmong, useSort } from "@/desk/sort";
import { isSample, type Paper, samples, together, untouched } from "@/desk/desk";
import { addPapers, deskNow, layOnDesk, newId } from "@/desk/store";
import type { Job } from "@/engine/jobs";
import { type Say, said, told } from "@/engine/say";
import { locale, plural, t } from "@/i18n";
import { readableSize, toast, useIntake } from "@/kit";
import { pathOf, tools } from "@/tools/list";
import { Pictogram } from "@/tools/Pictogram";
import { useLocale } from "@/use-locale";
import { Bench } from "../Bench";
import { Check, Group, TextField } from "../fields";
import { type BodyProps, lightEnough, named, pagesWord, pdfs, stemOf, useOpenWork } from "../parts";
import { everything, pagesOf } from "../pick";
import { useResult } from "../result";
import { Slip } from "../Slip";
import { tellAll, useBegun, useWork } from "../work";

type Entry = { key: string; id: string; paper: Paper; /** Empty means all pages. */ text: string };
type State = { files: Entry[]; marks: boolean; odd: boolean; name: string; /** Files that somebody took out of the list. They are not offered again. */ out?: string[] };
const slug = "merge-pdf";
const entryOf = (paper: Paper): Entry => ({ key: newId(), id: paper.id, paper, text: "" });
const start: Entry[] = [
  { key: "book", id: samples.book.id, paper: samples.book, text: "" },
  { key: "letter", id: samples.letter.id, paper: samples.letter, text: "" },
];
/** Why a file cannot be part of a new one. */
const refusal = ({ name, locked }: Paper): Say => ({ text: locked === "hurt" ? "“{name}” is damaged and cannot be merged." : "“{name}” is locked with a password and cannot be merged.", values: { name } });
const chosen = ({ paper, text }: Entry) => pagesOf({ all: !text.trim(), text }, paper.pages.length, true);

export default function Merge({ desk, paper }: BodyProps) {
  useLocale();
  const opened = together(desk, paper);
  const work = useWork<State>(slug, "", desk, () => ({ files: opened.length ? opened.map(entryOf) : start, marks: true, odd: false, name: "" }));
  const { files, marks, odd, name } = work.value;
  const begun = useBegun(paper);
  const list = useRef<HTMLOListElement>(null);
  const set = (change: Partial<State> | ((now: State) => Partial<State>), label?: string) => work.set((now) => ({ ...now, ...(typeof change === "function" ? change(now) : change) }), label);

  const add = async (found: readonly File[]) => {
    if (!found.length) return;
    toast(t("Opening {name}…", { name: told(found[0].name) }), { id: "open", duration: Number.POSITIVE_INFINITY });
    const { good, bad } = await openAll(found, paperFrom);
    const open = good.filter(({ locked }) => !locked);
    const shut = good.filter(({ locked }) => locked);
    const wrong = [...bad, ...shut.map(refusal)];
    if (good.length) addPapers(good, deskNow() === untouched || isSample(deskNow().on) ? (open[0] ?? good[0]).id : undefined);
    if (open.length) {
      // The samples were only there to show how it works.
      set((now) => ({ files: [...now.files.filter((one) => !one.paper.sample), ...open.map(entryOf)] }));
      toast.success(plural(open.length, "{count} file added", "{count} files added"), { id: "open", action: { label: t("Undo"), onClick: work.undo } });
    }
    tellAll(wrong, !open.length);
  };
  const intake = useIntake({ accept: pdfs, multiple: true, dropText: t("Drop PDF files here"), onFiles: (found) => void add(found) });

  const sort = useSort({ list, keys: files.map(({ key }) => key), down: true, onMove: (keys, to) => set((now) => ({ files: movedTo(now.files, ({ key }) => key, keys, to) })) });
  useFlip(list, files.map(({ key }) => key).join(" "));

  const picks = files.map(chosen);
  const wrong = picks.findIndex(({ trouble }) => trouble);
  // A file that has to begin on a new sheet gets an empty page before it.
  const count = picks.reduce((sum, { pages }) => sum + (odd && sum % 2 ? 1 : 0) + pages.length, 0);
  const size = files.reduce((sum, one) => sum + one.paper.size, 0);
  const job: Job | null = files.length > 1 && wrong < 0 ? { do: "merge", parts: files.map((one, index) => ({ file: one.id, name: one.paper.name, title: stemOf(one.paper.name), pages: picks[index].pages })), marks, odd } : null;
  const result = useResult(job, begun && size <= lightEnough);
  const suggested = files[0] ? named(files[0].paper, "merged.pdf") : stemOf(t("merged.pdf"));
  useOpenWork(slug, paper.id, job, `${name || suggested}.pdf`, work.touched);
  const step = (index: number, by: number) => set((now) => ({ files: movedTo(now.files, ({ key }) => key, [now.files[index].key], index + by) }));
  const held = sort.drag && files.find(({ key }) => key === sort.drag?.keys[0]);
  const shut = desk.tray.filter(({ group, locked }) => locked && group !== undefined && group === paper.group);
  const missing = opened.filter(({ id }) => !work.value.out?.includes(id) && !files.some((one) => one.id === id));

  return (
    <Bench
      slug={slug}
      about={
        <span className="bar-facts" data-user-content="">
          {plural(files.length, "{count} file", "{count} files")}, {pagesWord(count)}
        </span>
      }
      history={work}
      intake={intake}
      open="Add PDF files"
      bar={
        <button type="button" className="btn small" disabled={files.length < 2} onClick={() => set((now) => ({ files: [...now.files].sort((a, b) => a.paper.name.localeCompare(b.paper.name, locale(), { numeric: true })) }))}>
          Sort by name
        </button>
      }
      options={
        <>
          <Group title="In the new PDF">
            <Check label="A bookmark for every file" checked={marks} hint="Bookmarks that the files bring along are placed below it." onChange={(next) => set({ marks: next })} />
            <Check label="Every file begins on a new sheet" checked={odd} hint="For printing on both sides. An empty page is put in where it is needed." onChange={(next) => set({ odd: next })} />
          </Group>
          {files.length === 1 ? (
            <Group title="Only one PDF?" hint="Add another one to merge them, or go on with this one in another tool.">
              <div className="next-tools">
                <ul>
                  {tools
                    .filter((tool) => tool.slug !== slug && tool.slug !== "jpg-to-pdf")
                    .slice(0, 8)
                    .map((tool) => (
                      <li key={tool.slug}>
                        <Link href={pathOf(tool.slug)} prefetch={false} onClick={() => layOnDesk(files[0].id)}>
                          <Pictogram tool={tool.slug} size={28} />
                          <span>{tool.name}</span>
                        </Link>
                      </li>
                    ))}
                </ul>
              </div>
            </Group>
          ) : null}
        </>
      }
      slip={
        <Slip
          tool={slug}
          before={undefined}
          after={pagesWord(count)}
          result={result}
          name={name}
          suggested={suggested}
          onName={(next) => work.amend((now) => ({ ...now, name: next }))}
          ending="pdf"
          blocked={files.length < 2 ? t("Add at least two PDF files to merge.") : wrong >= 0 ? t("Check the pages of “{name}”.", { name: told(files[wrong].paper.name) }) : undefined}
        />
      }
    >
      {missing.length ? (
        <div className="left-over calm">
          <p data-user-content="">
            {missing.length > 1 ? plural(missing.length, "{count} file lies on the desk, but not in this list.", "{count} files lie on the desk, but not in this list.") : t("“{name}” lies on the desk, but not in this list.", { name: told(missing[0].name) })}
          </p>
          <button type="button" className="btn small main" onClick={() => set((now) => ({ files: [...now.files.filter((one) => !one.paper.sample), ...missing.map(entryOf)] }))}>
            {missing.length > 1 ? "Add them" : "Add it"}
          </button>
          {files.some((one) => !one.paper.sample) ? (
            <button type="button" className="btn small" onClick={() => set({ files: opened.map(entryOf) })}>
              Start a new list
            </button>
          ) : null}
        </div>
      ) : null}
      {shut.length ? (
        <div className="left-over">
          <p data-user-content="">{shut.length > 1 ? plural(shut.length, "{count} file is locked or damaged and cannot be merged.", "{count} files are locked or damaged and cannot be merged.") : said(refusal(shut[0]))}</p>
        </div>
      ) : null}
      <ol ref={list} className="bundles" onPointerDown={sort.onPointerDown} onKeyDown={sort.onKeyDown}>
        {files.map((one, index) => {
          const { pages, trouble } = picks[index];
          const shown = pages.length ? pages : everything(one.paper.pages.length);
          return (
            <li key={one.key} data-key={one.key} className="bundle" data-moving={sort.drag?.keys.includes(one.key) || undefined}>
              <button type="button" className="bundle-grip" data-grip="" aria-label={t("Move “{name}”", { name: one.paper.name })} title={t("Drag to move")}>
                <GripVertical size={20} aria-hidden="true" />
              </button>
              <div className="fan" aria-hidden="true">
                {shown.slice(0, 7).map((page, place) => (
                  <span key={`${place} ${page}`} className="fan-page">
                    <Sheet paper={one.paper} page={page} />
                  </span>
                ))}
                {shown.length > 7 ? <span className="fan-more" data-user-content="">{`+${shown.length - 7}`}</span> : null}
              </div>
              <div className="bundle-text">
                <h2 data-user-content="">
                  <bdi>{one.paper.name}</bdi>
                </h2>
                <p>
                  {one.paper.sample ? <em>Sample</em> : null}
                  <span data-user-content="">{pagesWord(one.paper.pages.length)}</span>
                  <span data-user-content="">{readableSize(one.paper.size)}</span>
                </p>
              </div>
              <div className="bundle-range" data-still="">
                <TextField label="Pages" value={one.text} placeholder={t("All pages")} ltr wrong={trouble && said(trouble)} hint={one.text.trim() ? plural(pages.length, "{count} page, in this order", "{count} pages, in this order") : undefined} onChange={(text) => set((now) => ({ files: now.files.map((entry) => (entry.key === one.key ? { ...entry, text } : entry)) }), `range-${one.key}`)} />
              </div>
              <div className="bundle-tools" data-still="">
                <button type="button" className="icon-btn" disabled={index === 0} aria-label={t("Move {name} earlier", { name: one.paper.name })} title={t("Move {name} earlier", { name: one.paper.name })} onClick={() => step(index, -1)}>
                  <ArrowUp size={18} aria-hidden="true" />
                </button>
                <button type="button" className="icon-btn" disabled={index === files.length - 1} aria-label={t("Move {name} later", { name: one.paper.name })} title={t("Move {name} later", { name: one.paper.name })} onClick={() => step(index, 1)}>
                  <ArrowDown size={18} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  aria-label={t("Remove {name}", { name: one.paper.name })}
                  title={t("Remove {name}", { name: one.paper.name })}
                  onClick={() => {
                    set((now) => ({ files: now.files.filter(({ key }) => key !== one.key), out: [...(now.out ?? []), one.id] }));
                    toast(t("Removed {name}", { name: told(one.paper.name) }), { id: "open", action: { label: t("Undo"), onClick: work.undo } });
                  }}
                >
                  <X size={18} aria-hidden="true" />
                </button>
              </div>
            </li>
          );
        })}
        {sort.gap ? <Gap at={sort.gap} /> : null}
      </ol>
      <button type="button" className="add-place" onClick={intake.pick}>
        <FilePlus2 size={22} aria-hidden="true" />
        <span>{files.length ? "Add more PDF files" : "Add PDF files"}</span>
      </button>
      <Ghost sort={sort} total={files.length} label={held ? (sort.drag?.to === placeAmong(files.map(({ key }) => key), [held.key]) ? t("“{name}” stays where it is", { name: told(held.paper.name) }) : t("“{name}” becomes number {position}", { name: told(held.paper.name), position: (sort.drag?.to ?? 0) + 1 })) : ""}>
        {held ? <Sheet paper={held.paper} page={0} /> : null}
      </Ghost>
    </Bench>
  );
}
