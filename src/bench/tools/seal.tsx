"use client";
import { ImageUp } from "lucide-react";
import { type KeyboardEvent, type PointerEvent, useRef, useState } from "react";
import { isPdf, openAll, pictureEndings, pictureFrom } from "@/desk/open";
import { Pages } from "@/desk/Pages";
import { Marks } from "@/desk/Sheet";
import { type Look, type PictureItem, sampleSeal } from "@/desk/desk";
import { usePicture } from "@/desk/usePicture";
import type { Job } from "@/engine/jobs";
import { type PicturePlace, pictureStamps } from "@/engine/place";
import { told } from "@/engine/say";
import { t } from "@/i18n";
import { toast, useIntake } from "@/kit";
import { useLocale } from "@/use-locale";
import { Bench } from "../Bench";
import { Choices, Group, Slider } from "../fields";
import { type BodyProps, LeftOver, lightEnough, named, pagesWord, pdfs, ScopeField, Stage, useOpenWork, usePageWidth } from "../parts";
import { everyPage, everything, pagesOf, type Scope, scopeOf } from "../pick";
import { Places } from "../Places";
import { useResult } from "../result";
import { Slip } from "../Slip";
import { layDown, tellAll, useBegun, useWork } from "../work";

type State = { picture: PictureItem; place: PicturePlace; scale: number; margin: number; opacity: number; angle: number; scope: Scope; name: string };
const usual: State = { picture: sampleSeal, place: "bottom-right", scale: 28, margin: 30, opacity: 80, angle: -8, scope: everyPage, name: "" };
const slug = "image-watermark";
const clamp = (value: number) => Math.min(1, Math.max(0, value));

export default function Seal({ desk, paper }: BodyProps) {
  useLocale();
  const count = paper.pages.length;
  const work = useWork<State>(slug, paper.id, desk, (last) => ({ ...usual, ...last, scope: everyPage, name: "" }));
  const { picture, place, scale, margin, opacity, angle, scope, name } = work.value;
  const begun = useBegun(paper);
  const wide = usePageWidth(slug, desk, 230, 130, 560);
  const file = useRef<HTMLInputElement>(null);
  const url = usePicture(picture);
  const { pages, trouble } = pagesOf(scope, count);
  const shape = picture.height / picture.width;
  const look = { scale: scale / 100, place, margin };
  const job: Job | null = pages.length ? { do: "seal", file: paper.id, name: paper.name, picture: { id: picture.id, name: picture.name, kind: picture.kind }, look: { ...look, opacity: opacity / 100, angle, pages } } : null;
  const result = useResult(job, begun && paper.size <= lightEnough);
  const suggested = named(paper, "watermarked.pdf");
  useOpenWork(slug, paper.id, job, `${name || suggested}.pdf`, work.touched);
  const set = (change: Partial<State>, label?: string) => work.set((now) => ({ ...now, ...change }), label);

  const takePicture = async (files: readonly File[]) => {
    const { good, bad } = await openAll(files.slice(0, 1), pictureFrom);
    tellAll(bad);
    if (good[0]) {
      set({ picture: good[0] });
      toast.success(t("“{name}” is the stamp now", { name: told(good[0].name) }), { id: "open", description: files.length > 1 ? t("There is one stamp at a time, so the other pictures were left out.") : undefined });
    }
  };
  const intake = useIntake({
    accept: `${pdfs},${pictureEndings}`,
    multiple: true,
    dropText: t("Drop a PDF or a picture here"),
    onFiles: (files) => {
      const documents = files.filter(isPdf);
      const pictures = files.filter((one) => !isPdf(one));
      if (documents.length) void layDown(documents);
      if (pictures.length) void takePicture(pictures);
    },
  });

  return (
    <Bench
      slug={slug}
      paper={paper}
      history={work}
      intake={intake}
      page={wide}
      options={
        <>
          <Group title="Picture of the stamp">
            <div className="stamp-picture">
              <span className="stamp-thumb">{url ? <img src={url} alt="" /> : null}</span>
              <div>
                <p data-user-content="">
                  <bdi>{picture.name}</bdi>
                </p>
                <p className="hint" data-user-content="">
                  {t("{width} × {height} pixels", { width: picture.width, height: picture.height })}
                </p>
              </div>
            </div>
            <button type="button" className="btn" onClick={() => file.current?.click()}>
              <ImageUp size={18} aria-hidden="true" />
              Choose another picture
            </button>
            <input
              ref={file}
              type="file"
              accept={pictureEndings}
              hidden
              aria-label={t("Choose another picture")}
              onChange={(event) => {
                void takePicture([...(event.target.files ?? [])]);
                event.target.value = "";
              }}
            />
          </Group>
          <Group title="Position" hint="Or drag the stamp on a page. The arrow keys move it, too.">
            <div className="beside">
              <Places value={typeof place === "string" && place !== "tiled" ? place : null} onChange={(next) => set({ place: next })} />
              <Choices
                label="Repeat"
                className="tall"
                value={place === "tiled" ? "tiled" : "once"}
                choices={[
                  { value: "once", label: "Once" },
                  { value: "tiled", label: "Tiled" },
                ]}
                onChange={(next) => set({ place: next === "tiled" ? "tiled" : "center" })}
              />
            </div>
            <Slider label="Margin" value={margin} min={0} max={96} unit="pt" disabled={typeof place !== "string" || place === "tiled" || place === "center"} onChange={(next) => set({ margin: next }, "margin")} />
          </Group>
          <Group title="Look">
            <Slider label="Size" value={scale} min={5} max={100} unit="%" onChange={(next) => set({ scale: next }, "scale")} />
            <Slider label="Rotation" value={angle} min={-180} max={180} unit="°" onChange={(next) => set({ angle: next }, "angle")} />
            <Slider label="Opacity" value={opacity} min={5} max={100} unit="%" onChange={(next) => set({ opacity: next }, "opacity")} />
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
          blocked={paper.locked ? t("This file cannot be changed.") : trouble ? t("Write down which pages to stamp.") : undefined}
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
          above={({ page }) => {
            const sheet = paper.pages[page];
            if (!url || !sheet || !pages.includes(page)) return null;
            return <Stamp key={page} url={url} sheet={sheet} shape={shape} look={look} opacity={opacity / 100} angle={angle} page={page} onMove={(at) => set({ place: at }, "drag")} />;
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

type StampProps = { url: string; sheet: Look; shape: number; look: { scale: number; place: PicturePlace; margin: number }; opacity: number; angle: number; page: number; onMove: (at: { x: number; y: number }) => void };
/** The stamp on a page. It can be taken and put somewhere else. */
function Stamp({ url, sheet, shape, look, opacity, angle, page, onMove }: StampProps) {
  const [held, setHeld] = useState<{ x: number; y: number } | null>(null);
  const { size, at } = pictureStamps(sheet, shape, held ? { ...look, place: held } : look);
  const tiled = look.place === "tiled" && !held;
  const first = at[0];
  const share = { x: first.x / sheet.width, y: first.y / sheet.height };
  const down = (event: PointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    const target = event.currentTarget;
    target.focus();
    const box = target.closest(".above")?.getBoundingClientRect();
    if (!box) return;
    const from = { x: event.clientX, y: event.clientY };
    let now = share;
    let moved = false;
    target.setPointerCapture(event.pointerId);
    const move = (one: globalThis.PointerEvent) => {
      const way = { x: one.clientX - from.x, y: one.clientY - from.y };
      if (!moved && Math.hypot(way.x, way.y) < 4) return;
      moved = true;
      now = { x: clamp(share.x + way.x / box.width), y: clamp(share.y - way.y / box.height) };
      // It stops on the middle lines, where people want it.
      if (Math.abs(now.x - 0.5) < 0.015) now.x = 0.5;
      if (Math.abs(now.y - 0.5) < 0.015) now.y = 0.5;
      setHeld(now);
    };
    const stop = (done: boolean) => {
      target.removeEventListener("pointermove", move);
      target.removeEventListener("pointerup", up);
      target.removeEventListener("pointercancel", lost);
      setHeld(null);
      if (done && moved) onMove(now);
    };
    const up = () => stop(true);
    const lost = () => stop(false);
    target.addEventListener("pointermove", move);
    target.addEventListener("pointerup", up);
    target.addEventListener("pointercancel", lost);
  };
  const key = (event: KeyboardEvent) => {
    const step = event.shiftKey ? 0.05 : 0.01;
    const ways: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] };
    const way = ways[event.key];
    if (!way) return;
    event.preventDefault();
    event.stopPropagation();
    onMove({ x: clamp(share.x + way[0]), y: clamp(share.y + way[1]) });
  };
  return (
    <>
      <Marks look={sheet}>
        {held ? <path className="middle" d={`${held.x === 0.5 ? `M${sheet.width / 2} 0V${sheet.height}` : ""}${held.y === 0.5 ? `M0 ${sheet.height / 2}H${sheet.width}` : ""}`} /> : null}
        <g opacity={opacity}>
          {at.map(({ x, y }, index) => (
            <image key={index} href={url} x={-size.width / 2} y={-size.height / 2} width={size.width} height={size.height} preserveAspectRatio="none" transform={`translate(${x} ${sheet.height - y}) rotate(${-angle})`} />
          ))}
        </g>
      </Marks>
      {tiled ? null : (
        <button
          type="button"
          className="stamp-grip"
          data-still=""
          aria-label={t("Move the stamp on page {page}", { page: page + 1 })}
          title={t("Drag to move the stamp")}
          onPointerDown={down}
          onKeyDown={key}
          style={{ left: `${share.x * 100}%`, bottom: `${share.y * 100}%`, inlineSize: `${(size.width / sheet.width) * 100}%`, blockSize: `${(size.height / sheet.height) * 100}%`, rotate: `${-angle}deg` }}
        />
      )}
    </>
  );
}
