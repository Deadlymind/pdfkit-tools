"use client";
// Extract and Delete are the same thing seen from two sides: some pages stay together and the others go.
import { Check as Tick } from "lucide-react";
import { useRef } from "react";
import { Pages } from "@/desk/Pages";
import type { Job } from "@/engine/jobs";
import { zip } from "@/engine/zip";
import { plural, t } from "@/i18n";
import { useCommands } from "@/kit";
import { useLocale } from "@/use-locale";
import { Bench } from "../Bench";
import { Choices, Group } from "../fields";
import { type BodyProps, LeftOver, lightEnough, named, pagesNamed, pagesWord, Stage, stemOf, useOpenWork, usePageWidth, usePdfIntake } from "../parts";
import { PickButtons } from "../PickButtons";
import { everything, others, pressed } from "../pick";
import { useResult } from "../result";
import { Slip } from "../Slip";
import { useBegun, useWork } from "../work";
import { Crossed } from "./Crossed";

type State = { picked: number[]; /** One PDF for each page. */ single: boolean; name: string };

export function SelectPages({ desk, paper, mode }: BodyProps & { mode: "extract" | "delete" }) {
  useLocale();
  const slug = mode === "extract" ? "extract-pages" : "delete-pages";
  const count = paper.pages.length;
  // The sample starts with something chosen, so that everybody sees at once what the tool does.
  const work = useWork<State>(slug, paper.id, desk, (before) => ({ picked: paper.sample === "book" ? (mode === "extract" ? [1, 2, 5] : [4, 7]) : [], single: before?.single ?? false, name: "" }));
  const { picked, single, name } = work.value;
  const begun = useBegun(paper);
  const intake = usePdfIntake();
  const size = usePageWidth(slug, desk, 190);
  const last = useRef<number | null>(null);
  const kept = mode === "extract" ? picked : others(picked, count);
  const several = mode === "extract" && single && picked.length > 1;
  const on = { file: paper.id, name: paper.name };
  const useful = picked.length > 0 && kept.length > 0;
  const job: Job | null = !useful ? null : several ? { do: "split", ...on, parts: picked.map((page) => ({ start: page, end: page })) } : { do: "pick", ...on, pages: kept };
  const result = useResult(job, begun && paper.size <= lightEnough);
  const suggested = named(paper, several ? "pages.zip" : mode === "extract" ? (picked.length === 1 ? t("page-{page}", { page: picked[0] + 1 }) : "extracted.pdf") : "edited.pdf");
  useOpenWork(slug, paper.id, several ? null : job, `${name || suggested}.pdf`, work.touched);
  const pick = (next: number[]) => work.set((now) => ({ ...now, picked: next }));
  useCommands([
    { id: "all", title: t("Select all pages"), group: t("Pages"), keys: "mod+a", run: () => pick(everything(count)), whileWriting: false },
    { id: "none", title: t("Deselect all"), group: t("Pages"), keys: "escape", run: () => pick([]), when: picked.length > 0 },
    { id: "invert", title: t("Invert selection"), group: t("Pages"), run: () => pick(others(picked, count)) },
  ]);
  const why = paper.locked ? t("This file cannot be changed.") : !picked.length ? t(mode === "extract" ? "Select at least one page." : "Select the pages to delete.") : !kept.length ? t("You can't delete every page — at least one page must remain.") : undefined;

  return (
    <Bench
      slug={slug}
      paper={paper}
      history={work}
      intake={intake}
      page={size}
      options={
        <>
          <Group title={mode === "extract" ? "Pages to keep" : "Pages to delete"} hint={mode === "extract" ? "Click pages to select them. Shift+click selects a range." : "Click the pages you want to remove. Shift+click marks a range."}>
            <PickButtons count={count} picked={picked} onPick={pick} />
          </Group>
          {mode === "extract" ? (
            <Group title="Save as">
              <Choices
                label="Save as"
                value={single ? "each" : "one"}
                choices={[
                  { value: "one", label: "One PDF" },
                  { value: "each", label: "One PDF per page" },
                ]}
                onChange={(value) => work.set((now) => ({ ...now, single: value === "each" }))}
              />
            </Group>
          ) : null}
          {mode === "delete" && picked.length && kept.length ? (
            <p className="hint" data-user-content="">
              {t("{pages} will not be in the new file, and neither will anything that is on them.", { pages: pagesNamed(picked) })}
            </p>
          ) : null}
        </>
      }
      slip={
        <Slip
          tool={slug}
          before={{ pages: count, size: paper.size }}
          after={several ? plural(picked.length, "{count} file", "{count} files") : pagesWord(kept.length)}
          result={result}
          name={name}
          suggested={suggested}
          onName={(next) => work.amend((now) => ({ ...now, name: next }))}
          ending={several ? "zip" : "pdf"}
          blocked={why}
          pack={several ? ({ files }) => zip(files.map(({ bytes }, index) => ({ name: `${stemOf(paper.name)}_${t("page-{page}", { page: picked[index] + 1 })}.pdf`, bytes: new Uint8Array(bytes) }))) : undefined}
        />
      }
    >
      <LeftOver tool={slug} desk={desk} paper={paper} />
      <Stage paper={paper}>
        <Pages
          paper={paper}
          cells={everything(count).map((page) => ({ key: `${page}`, page }))}
          label={({ page }) => t("Page {page}", { page: page + 1 })}
          pressed={({ page }) => picked.includes(page)}
          onPress={({ page }, { range }) => {
            pick(pressed(picked, page, last.current, range));
            last.current = page;
          }}
          tone={({ page }) => (picked.includes(page) ? (mode === "extract" ? "on" : "gone") : mode === "extract" && picked.length ? "dim" : "")}
          over={({ page }) =>
            mode === "extract" ? (
              picked.includes(page) ? (
                <span className="tick">
                  <Tick size={17} strokeWidth={3} />
                </span>
              ) : (
                <span className="tick empty" />
              )
            ) : picked.includes(page) ? (
              <Crossed look={paper.pages[page]} />
            ) : null
          }
          foot={({ page }) => (
            <span data-user-content="">
              <strong>{page + 1}</strong>
              {mode === "delete" && picked.includes(page) ? <em>{t("left out")}</em> : null}
            </span>
          )}
        />
      </Stage>
    </Bench>
  );
}
