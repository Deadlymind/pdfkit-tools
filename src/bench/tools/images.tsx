"use client";
import { Check as Tick, Download, LoaderCircle } from "lucide-react";
import { useRef, useState } from "react";
import { Pages } from "@/desk/Pages";
import { paintPage } from "@/desk/pdfjs";
import type { Paper } from "@/desk/desk";
import { bytesOf } from "@/desk/store";
import { isStopped, type JobOptions } from "@/desk/work";
import type { Made } from "@/engine/jobs";
import { formatPageSelection } from "@/engine/ranges";
import { said, Trouble, troubleOf } from "@/engine/say";
import { zip } from "@/engine/zip";
import { plural, t } from "@/i18n";
import { fileName, picture, readableSize, save, toast, useCommands } from "@/kit";
import { useLocale } from "@/use-locale";
import { Bench } from "../Bench";
import { Choices, Group, Slider } from "../fields";
import { type BodyProps, named, Stage, stemOf, usePageWidth, usePdfIntake, useTwice } from "../parts";
import { PickButtons } from "../PickButtons";
import { everything, others, pressed } from "../pick";
import { useMaking } from "../result";
import { type Ending, Slip } from "../Slip";
import { useBegun, useWork } from "../work";

const kinds = { png: "image/png", jpg: "image/jpeg", webp: "image/webp" } as const satisfies Partial<Record<Ending, string>>;
type Kind = keyof typeof kinds;
type State = { picked: number[]; kind: Kind; dpi: 72 | 150 | 300; quality: number; name: string };
const slug = "pdf-to-image";
/** More than this is more than a browser keeps in memory. */
const mostBytes = 1_500_000_000;

async function paintAll(paper: Paper, { picked, kind, dpi, quality }: Pick<State, "picked" | "kind" | "dpi" | "quality">, { tell, signal }: JobOptions): Promise<Made> {
  const files: Made["files"] = [];
  const smaller: number[] = [];
  let sum = 0;
  await bytesOf(paper.id);
  for (const page of picked) {
    if (signal?.aborted) throw new DOMException("Nobody waits for this any more.", "AbortError");
    const { canvas, scale } = await paintPage(paper.id, page, { scale: dpi / 72, signal });
    if (scale < (dpi / 72) * 0.995) smaller.push(page);
    const blob = await picture(canvas, kinds[kind], quality / 100).catch(() => {
      throw new Trouble("Your browser could not prepare the image.");
    });
    canvas.width = 0;
    // Browsers that do not know a kind quietly give PNG.
    if (blob.type !== kinds[kind]) throw new Trouble("This browser cannot write this kind of image. Choose PNG or JPEG.");
    files.push({ bytes: new Uint8Array(await blob.arrayBuffer()), pages: 1 });
    sum += blob.size;
    if (files.length >= 3 && (sum / files.length) * picked.length > mostBytes) throw new Trouble("All images together would be about {size}, more than a browser can hold. Choose fewer pages or a lower resolution.", { size: readableSize((sum / files.length) * picked.length) });
    tell?.(files.length / picked.length);
    // Lets the page answer between two pages.
    await new Promise((done) => setTimeout(done));
  }
  return { files, notes: [], ...(smaller.length ? { smaller } : {}) };
}

export default function Images({ desk, paper }: BodyProps) {
  useLocale();
  const count = paper.pages.length;
  const work = useWork<State>(slug, paper.id, desk, (last) => ({ kind: last?.kind ?? "png", dpi: last?.dpi ?? 150, quality: last?.quality ?? 90, picked: everything(count), name: "" }));
  const { picked, kind, dpi, quality, name } = work.value;
  const begun = useBegun(paper);
  const intake = usePdfIntake();
  const wide = usePageWidth(slug, desk, 190);
  const last = useRef<number | null>(null);
  const [one, setOne] = useState<number | null>(null);
  const key = picked.length ? JSON.stringify([paper.id, picked, kind, dpi, kind === "png" ? 0 : quality]) : "";
  const result = useMaking(key, (options) => paintAll(paper, { picked, kind, dpi, quality }, options), begun && picked.length <= 8 && dpi < 300);
  const pad = String(count).length;
  const nameOf = (page: number) => `${stemOf(paper.name)}_${t("page-{page}", { page: String(page + 1).padStart(pad, "0") })}`;
  const several = picked.length > 1;
  const suggested = several ? named(paper, "images.zip") : picked.length ? nameOf(picked[0]) : named(paper, "images.zip");
  const pick = (next: number[]) => work.set((now) => ({ ...now, picked: next }));
  const first = paper.pages[picked[0] ?? 0];
  const pixels = first && { width: Math.round((first.width * dpi) / 72), height: Math.round((first.height * dpi) / 72) };
  useCommands([
    { id: "all", title: t("Select all pages"), group: t("Pages"), keys: "mod+a", run: () => pick(everything(count)), whileWriting: false },
    { id: "none", title: t("Deselect all"), group: t("Pages"), keys: "escape", run: () => pick([]), when: picked.length > 0 },
    { id: "invert", title: t("Invert selection"), group: t("Pages"), run: () => pick(others(picked, count)) },
  ]);
  const twice = useTwice();
  const saveOne = async (page: number) => {
    if (one !== null || twice(page, kind, dpi, quality)) return;
    setOne(page);
    try {
      const at = result.made ? picked.indexOf(page) : -1;
      const { files } = at >= 0 && result.made ? { files: [result.made.files[at]] } : await paintAll(paper, { picked: [page], kind, dpi, quality }, {});
      save(new Blob([new Uint8Array(files[0].bytes)], { type: kinds[kind] }), fileName(nameOf(page), kind));
    } catch (error) {
      if (!isStopped(error)) toast.error(said(troubleOf(error)));
    }
    setOne(null);
  };

  return (
    <Bench
      slug={slug}
      paper={paper}
      history={work}
      intake={intake}
      page={wide}
      options={
        <>
          <Group title="Pages to export">
            <PickButtons count={count} picked={picked} onPick={pick} />
          </Group>
          <Group title="Format" hint={kind === "png" ? "Nothing is lost. Best for text and drawings." : kind === "jpg" ? "Smaller files. Best for photos and scans." : "The smallest files. Older programs may not open them."}>
            <Choices
              label="Format"
              value={kind}
              choices={[
                { value: "png", label: "PNG" },
                { value: "jpg", label: "JPEG" },
                { value: "webp", label: "WebP" },
              ]}
              onChange={(next) => work.set((now) => ({ ...now, kind: next }))}
            />
            {kind === "png" ? null : <Slider label="Quality" value={quality} min={40} max={100} unit="%" onChange={(next) => work.set((now) => ({ ...now, quality: next }), "quality")} />}
          </Group>
          <Group title="Resolution" hint={pixels ? <span data-user-content="">{t("Page {page} becomes {width} × {height} pixels.", { page: (picked[0] ?? 0) + 1, ...pixels })}</span> : undefined}>
            <Choices
              label="Resolution"
              value={dpi}
              choices={[
                { value: 72, label: "72 DPI" },
                { value: 150, label: "150 DPI" },
                { value: 300, label: "300 DPI" },
              ]}
              onChange={(next) => work.set((now) => ({ ...now, dpi: next }))}
            />
          </Group>
          {result.busy && picked.length > 8 ? (
            <button type="button" className="btn" onClick={result.cancel}>
              Stop
            </button>
          ) : null}
        </>
      }
      slip={
        <Slip
          tool={slug}
          before={{ pages: count, size: paper.size }}
          after={plural(picked.length, "{count} image", "{count} images")}
          result={result}
          name={name}
          suggested={suggested}
          onName={(next) => work.amend((now) => ({ ...now, name: next }))}
          ending={several ? "zip" : kind}
          blocked={paper.locked === "open" ? t("Open the file with its password first.") : picked.length ? undefined : t("Select at least one page.")}
          pack={several ? ({ files }) => zip(files.map(({ bytes }, index) => ({ name: `${nameOf(picked[index])}.${kind}`, bytes: new Uint8Array(bytes) }))) : undefined}
        >
          {result.made?.smaller ? (
            <p className="slip-note" data-user-content="">
              {plural(result.made.smaller.length, "Page {pages} is so large that this browser can only paint it smaller.", "Pages {pages} are so large that this browser can only paint them smaller.", { pages: formatPageSelection(result.made.smaller) })}
            </p>
          ) : null}
        </Slip>
      }
    >
      <Stage paper={paper} reads>
        <Pages
          paper={paper}
          cells={everything(count).map((page) => ({ key: `${page}`, page }))}
          label={({ page }) => t("Page {page}", { page: page + 1 })}
          pressed={({ page }) => picked.includes(page)}
          onPress={({ page }, { range }) => {
            pick(pressed(picked, page, last.current, range));
            last.current = page;
          }}
          tone={({ page }) => (picked.includes(page) ? "on" : "dim")}
          over={({ page }) =>
            picked.includes(page) ? (
              <span className="tick">
                <Tick size={17} strokeWidth={3} />
              </span>
            ) : (
              <span className="tick empty" />
            )
          }
          foot={({ page }) => (
            <>
              <span>
                <strong data-user-content="">{page + 1}</strong>
              </span>
              <button type="button" className="btn small foot-save" disabled={one !== null} aria-label={t("Download {name}", { name: `${nameOf(page)}.${kind}` })} onClick={() => void saveOne(page)}>
                {one === page ? <LoaderCircle size={17} className="turning" aria-hidden="true" /> : <Download size={17} aria-hidden="true" />}
                <span>{one === page ? "Working…" : "Download"}</span>
              </button>
            </>
          )}
        />
      </Stage>
    </Bench>
  );
}
