"use client";
import { looks, useLines } from "@/desk/letters";
import { Pages } from "@/desk/Pages";
import { Marks } from "@/desk/Sheet";
import type { Job } from "@/engine/jobs";
import { type Face, faces, type Layout, stampSize, textStamps, wasShrunk } from "@/engine/place";
import { t } from "@/i18n";
import { useLocale } from "@/use-locale";
import { Bench } from "../Bench";
import { Choices, Colour, Group, Select, Slider, TextField } from "../fields";
import { type BodyProps, faceNames, inks, LeftOver, lightEnough, named, pagesWord, ScopeField, Stage, useOpenWork, usePageWidth, usePdfIntake } from "../parts";
import { everyPage, everything, pagesOf, type Scope, scopeOf } from "../pick";
import { useResult } from "../result";
import { Slip } from "../Slip";
import { useBegun, useWork } from "../work";

type State = { /** Null as long as nobody has typed: then it is the word below, in the language of the page. */ text: string | null; face: Face; layout: Layout; size: number; colour: string; opacity: number; angle: number; scope: Scope; name: string };
const usual: State = { text: null, face: "helvetica-bold", layout: "center", size: 64, colour: "#c3263a", opacity: 25, angle: 45, scope: everyPage, name: "" };
const ready = ["CONFIDENTIAL", "DRAFT", "COPY", "PAID"] as const;
const slug = "text-watermark";

export default function Words({ desk, paper }: BodyProps) {
  useLocale();
  const count = paper.pages.length;
  const work = useWork<State>(slug, paper.id, desk, (last) => ({ ...usual, ...last, scope: everyPage, name: "" }));
  const { face, layout, size, colour, opacity, angle, scope, name } = work.value;
  const typed = work.value.text ?? t(ready[0]);
  const text = typed.replace(/\s+/g, " ").trim();
  const begun = useBegun(paper);
  const intake = usePdfIntake();
  const wide = usePageWidth(slug, desk, 230, 130, 560);
  const { pages, trouble } = pagesOf(scope, count);
  const lines = useLines(text ? [text] : [], face, colour);
  const line = lines?.get(text);
  const job: Job | null = text && line && pages.length ? { do: "words", file: paper.id, name: paper.name, look: { text, drawn: line.drawn, face, size, colour, opacity: opacity / 100, angle, layout, pages } } : null;
  const shrunk = line !== undefined && pages.some((page) => wasShrunk(paper.pages[page], line, { size, angle, layout }));
  const result = useResult(job, begun && paper.size <= lightEnough, !lines);
  const suggested = named(paper, "watermarked.pdf");
  useOpenWork(slug, paper.id, job, `${name || suggested}.pdf`, work.touched);
  const set = (change: Partial<State>, label?: string) => work.set((now) => ({ ...now, ...change }), label);

  return (
    <Bench
      slug={slug}
      paper={paper}
      history={work}
      intake={intake}
      page={wide}
      options={
        <>
          <Group title="Text">
            <TextField label="Words of the stamp" value={typed} maxLength={120} wrong={text ? undefined : t("Enter the watermark text.")} onChange={(next) => set({ text: next }, "text")} />
            <div className="quick">
              {ready.map((word) => (
                <button key={word} type="button" className="btn small" onClick={() => set({ text: t(word) })}>
                  {word}
                </button>
              ))}
            </div>
            <Select label="Font" value={face} choices={faces.map((value) => ({ value, label: faceNames[value] }))} onChange={(next) => set({ face: next })} />
          </Group>
          <Group title="Layout">
            <Choices
              label="Layout"
              value={layout}
              choices={[
                { value: "center", label: "Centred" },
                { value: "tiled", label: "Tiled" },
              ]}
              onChange={(next) => set({ layout: next })}
            />
            <Slider label="Size" value={size} min={12} max={160} unit="pt" onChange={(next) => set({ size: next }, "size")} />
            {shrunk ? (
              <p className="hint" role="status">
                At this size some words would run off the page, so they are set smaller.
              </p>
            ) : null}
            <Slider label="Rotation" value={angle} min={-90} max={90} unit="°" onChange={(next) => set({ angle: next }, "angle")} />
          </Group>
          <Group title="Ink">
            <Slider label="Opacity" value={opacity} min={5} max={100} unit="%" onChange={(next) => set({ opacity: next }, "opacity")} />
            <Colour label="Colour" value={colour} presets={inks} onChange={(next) => set({ colour: next }, "colour")} />
          </Group>
          <Group title="Pages to stamp" hint="Click a page to leave it out.">
            <ScopeField label="All pages" scope={scope} count={count} onChange={(next) => set({ scope: next }, "scope")} />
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
          blocked={paper.locked ? t("This file cannot be changed.") : !text ? t("Enter the watermark text.") : trouble ? t("Write down which pages to stamp.") : undefined}
        />
      }
    >
      <LeftOver tool={slug} desk={desk} paper={paper} />
      <Stage paper={paper}>
        <Pages
          paper={paper}
          cells={everything(count).map((page) => ({ key: `${page}`, page }))}
          label={({ page }) => (pages.includes(page) ? t("Page {page}, with the stamp", { page: page + 1 }) : t("Page {page}, without the stamp", { page: page + 1 }))}
          pressed={({ page }) => pages.includes(page)}
          onPress={({ page }) => {
            const next = pages.includes(page) ? pages.filter((one) => one !== page) : [...pages, page].sort((a, b) => a - b);
            if (next.length) set({ scope: scopeOf(next, count) });
          }}
          over={({ page }) => {
            const look = paper.pages[page];
            if (!line || !look || !pages.includes(page)) return null;
            const type = stampSize(look, line, { size, angle, layout });
            const box = { width: line.width * type, height: line.height * type };
            return (
              <Marks look={look}>
                <g opacity={opacity / 100}>
                  {textStamps(look, box, layout).map(({ x, y }, index) => (
                    <g key={index} transform={`translate(${x} ${look.height - y}) rotate(${-angle})`}>
                      {line.url ? (
                        <image href={line.url} x={-box.width / 2} y={-box.height / 2} width={box.width} height={box.height} />
                      ) : (
                        <text x={-box.width / 2} y={box.height / 2} fontSize={type} fill={colour} fontFamily={looks[face].family} fontWeight={looks[face].weight} textLength={box.width} lengthAdjust="spacingAndGlyphs">
                          {text}
                        </text>
                      )}
                    </g>
                  ))}
                </g>
              </Marks>
            );
          }}
          foot={({ page }) => (
            <span>
              <strong data-user-content="">{page + 1}</strong>
            </span>
          )}
        />
      </Stage>
    </Bench>
  );
}
