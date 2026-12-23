"use client";
import { RotateCcw, RotateCw, Undo } from "lucide-react";
import { useRef, useState } from "react";
import { Pages } from "@/desk/Pages";
import { about } from "@/sample/about";
import { turnOf } from "@/engine/frame";
import type { Job } from "@/engine/jobs";
import { directionOf } from "@/engine/reading";
import { said, troubleOf } from "@/engine/say";
import { plural, t } from "@/i18n";
import { toast, useCommands } from "@/kit";
import { useLocale } from "@/use-locale";
import { Bench } from "../Bench";
import { Group } from "../fields";
import { type BodyProps, LeftOver, lightEnough, named, pagesNamed, pagesWord, Stage, useOpenWork, usePageWidth, usePdfIntake } from "../parts";
import { PickButtons } from "../PickButtons";
import { pressed } from "../pick";
import { useResult } from "../result";
import { Slip } from "../Slip";
import { useBegun, useWork } from "../work";

type State = { /** Clockwise, one for each page. More than a whole turn keeps the way it went. */ turns: number[]; picked: number[]; name: string };
const slug = "rotate-pdf";

export default function Rotate({ desk, paper }: BodyProps) {
  useLocale();
  const count = paper.pages.length;
  const work = useWork<State>(slug, paper.id, desk, () => ({ turns: Array.from({ length: count }, () => 0), picked: [], name: "" }));
  const { turns, picked, name } = work.value;
  const begun = useBegun(paper);
  const intake = usePdfIntake();
  const size = usePageWidth(slug, desk, 190);
  const last = useRef<number | null>(null);
  const [looking, setLooking] = useState(false);
  const changed = turns.filter((turn) => turnOf(turn)).length;
  const job: Job | null = changed ? { do: "rotate", file: paper.id, name: paper.name, turns: turns.map(turnOf) } : null;
  const result = useResult(job, begun && paper.size <= lightEnough);
  const suggested = named(paper, "rotated.pdf");
  useOpenWork(slug, paper.id, job, `${name || suggested}.pdf`, work.touched);

  const turn = (pages: readonly number[], by: number, label?: string) => work.set((now) => ({ ...now, turns: now.turns.map((one, page) => (pages.includes(page) ? one + by : one)) }), label);
  const chosen = picked.length ? picked : turns.map((_, page) => page);

  /** Reads which way the text runs, and turns the pages that lie on their side. */
  const upright = async () => {
    if (looking) return;
    setLooking(true);
    try {
      const found: { page: number; turn: number }[] = [];
      let text = false;
      if (paper.sample) {
        found.push(...about[paper.sample].sideways);
        text = true;
      } else {
        const { piecesOn } = await import("@/desk/pdfjs");
        for (let page = 0; page < count; page += 1) {
          const pieces = await piecesOn(paper.id, page);
          text ||= pieces.length > 0;
          const angle = pieces.length ? directionOf(pieces) : 0;
          if (angle) found.push({ page, turn: 360 - angle });
        }
      }
      const open = found.filter(({ page, turn: by }) => turnOf(turns[page]) !== by);
      if (open.length) {
        work.set((now) => ({ ...now, turns: now.turns.map((one, page) => {
          const by = found.find((entry) => entry.page === page)?.turn;
          return by === undefined ? one : one - turnOf(one) + (by > 180 ? by - 360 : by);
        }) }));
        toast.success(plural(open.length, "{count} page now stands upright", "{count} pages now stand upright"), { id: "upright" });
      } else toast(text ? t("No page lies on its side.") : t("These pages hold no text, so the way up cannot be found. Turn them by hand."), { id: "upright" });
    } catch (error) {
      toast.error(said(troubleOf(error)));
    }
    setLooking(false);
  };

  useCommands([
    { id: "left", title: t("Left 90°"), group: t("Pages"), keys: "l", run: () => turn(chosen, -90) },
    { id: "right", title: t("Right 90°"), group: t("Pages"), keys: "r", run: () => turn(chosen, 90) },
    { id: "half", title: t("Turn upside down"), group: t("Pages"), run: () => turn(chosen, 180) },
    { id: "all", title: t("Select all pages"), group: t("Pages"), keys: "mod+a", run: () => work.amend((now) => ({ ...now, picked: now.turns.map((_, page) => page) })), whileWriting: false },
    { id: "none", title: t("Deselect all"), group: t("Pages"), keys: "escape", run: () => work.amend((now) => ({ ...now, picked: [] })), when: picked.length > 0 },
  ]);

  return (
    <Bench
      slug={slug}
      paper={paper}
      history={work}
      intake={intake}
      page={size}
      options={
        <>
          <Group title={picked.length ? "Turn the selected pages" : "Turn all pages"} hint={picked.length ? <span data-user-content="">{pagesNamed(picked)}</span> : "Click pages to turn only some of them."}>
            <div className="row even">
              <button type="button" className="btn" onClick={() => turn(chosen, -90)}>
                <RotateCcw size={18} aria-hidden="true" />
                Left 90°
              </button>
              <button type="button" className="btn" onClick={() => turn(chosen, 90)}>
                <RotateCw size={18} aria-hidden="true" />
                Right 90°
              </button>
            </div>
            <button type="button" className="btn" onClick={() => turn(chosen, 180)}>
              Turn upside down
            </button>
          </Group>
          <Group title="Select" hint="Hold Shift and click to select everything between two pages.">
            <PickButtons count={count} picked={picked} onPick={(next) => work.amend((now) => ({ ...now, picked: next }))} />
          </Group>
          <Group title="Pages on their side" hint="Reads which way the text runs, and turns the pages where it runs up or down.">
            <button type="button" className="btn" disabled={looking} onClick={() => void upright()}>
              {looking ? "Reading the pages…" : "Turn sideways pages upright"}
            </button>
          </Group>
          <button type="button" className="btn quiet" disabled={!changed} onClick={() => work.set((now) => ({ ...now, turns: now.turns.map((one) => one - turnOf(one) - (turnOf(one) > 180 ? -360 : 0)) }))}>
            <Undo size={17} aria-hidden="true" />
            Reset all pages
          </button>
        </>
      }
      slip={<Slip tool={slug} before={{ pages: count, size: paper.size }} after={pagesWord(count)} result={result} name={name} suggested={suggested} onName={(next) => work.amend((now) => ({ ...now, name: next }))} ending="pdf" blocked={paper.locked ? t("This file cannot be changed.") : changed ? undefined : t("Rotate at least one page.")} />}
    >
      <LeftOver tool={slug} desk={desk} paper={paper} />
      <Stage paper={paper}>
        <Pages
          paper={paper}
          cells={turns.map((_, page) => ({ key: `${page}`, page }))}
          square
          label={({ page }) => (turnOf(turns[page]) ? t("Page {page}, turned by {angle}°", { page: page + 1, angle: turnOf(turns[page]) }) : t("Page {page}", { page: page + 1 }))}
          pressed={({ page }) => picked.includes(page)}
          onPress={({ page }, { range }) => {
            const from = last.current;
            last.current = page;
            work.amend((now) => ({ ...now, picked: pressed(now.picked, page, from, range) }));
          }}
          tone={({ page }) => (picked.includes(page) ? "on" : "")}
          turn={({ page }) => turns[page]}
          foot={({ page }) => (
            <>
              <button type="button" className="icon-btn" aria-label={t("Rotate page {page} counter-clockwise", { page: page + 1 })} title={t("Rotate page {page} counter-clockwise", { page: page + 1 })} onClick={() => turn([page], -90, `turn-${page}`)}>
                <RotateCcw size={18} aria-hidden="true" />
              </button>
              <span data-user-content="">
                <strong>{page + 1}</strong>
                {turnOf(turns[page]) ? <em>{turnOf(turns[page])}°</em> : null}
              </span>
              <button type="button" className="icon-btn" aria-label={t("Rotate page {page} clockwise", { page: page + 1 })} title={t("Rotate page {page} clockwise", { page: page + 1 })} onClick={() => turn([page], 90, `turn-${page}`)}>
                <RotateCw size={18} aria-hidden="true" />
              </button>
            </>
          )}
        />
      </Stage>
    </Bench>
  );
}
