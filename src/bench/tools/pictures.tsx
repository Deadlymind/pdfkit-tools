"use client";
import { ArrowLeft, ArrowRight, FilePlus2, X } from "lucide-react";
import { useRef } from "react";
import { isPdf, openAll, pictureEndings, pictureFrom } from "@/desk/open";
import { Ghost, Pages } from "@/desk/Pages";
import { movedTo, placeAmong, useSort } from "@/desk/sort";
import { type PictureItem, samplePictures } from "@/desk/desk";
import { newId } from "@/desk/store";
import { usePicture } from "@/desk/usePicture";
import { inchesPerDot } from "@/engine/exif";
import type { Job } from "@/engine/jobs";
import { type PicturePage, picturePage } from "@/engine/place";
import { told } from "@/engine/say";
import { locale, plural, t } from "@/i18n";
import { toast, useIntake } from "@/kit";
import { useLocale } from "@/use-locale";
import { Bench } from "../Bench";
import { Choices, Group } from "../fields";
import { type BodyProps, lightEnough, pagesWord, pdfs, stemOf, useOpenWork, usePageWidth } from "../parts";
import { useResult } from "../result";
import { Slip } from "../Slip";
import { layDown, tellAll, useBegun, useWork } from "../work";

type Entry = PictureItem & { key: string };
type Margin = "none" | "small" | "large";
type State = { files: Entry[]; paper: PicturePage["paper"]; way: PicturePage["way"]; margin: Margin; name: string };
const margins: Record<Margin, number> = { none: 0, small: 18, large: 42 };
const start: Entry[] = samplePictures.map((one, index) => ({ ...one, key: `sample-${index}` }));
const slug = "jpg-to-pdf";

function Picture({ item }: { item: PictureItem }) {
  const url = usePicture(item);
  return url ? <img src={url} alt="" loading="lazy" decoding="async" /> : null;
}

export default function Pictures({ desk, paper: onDesk }: BodyProps) {
  useLocale();
  const work = useWork<State>(slug, "", desk, () => ({ files: start, paper: "a4", way: "auto", margin: "small", name: "" }));
  const { files, paper, way, margin, name } = work.value;
  const begun = useBegun(onDesk);
  const wide = usePageWidth(slug, desk, 210);
  const list = useRef<HTMLOListElement>(null);
  const set = (change: Partial<State> | ((now: State) => Partial<State>), label?: string) => work.set((now) => ({ ...now, ...(typeof change === "function" ? change(now) : change) }), label);

  const add = async (found: readonly File[]) => {
    const documents = found.filter(isPdf);
    const images = found.filter((one) => !isPdf(one));
    // Somebody brought a PDF to the tool for pictures: it goes on the desk, and the message says where it is.
    if (!images.length) return layDown(documents, t("It is a PDF already. The other tools can go on with it."));
    if (documents.length) toast(plural(documents.length, "{count} PDF was left out", "{count} PDFs were left out"), { description: t("Only pictures become pages here. Merge PDF puts the new file and the others together.") });
    toast(t("Opening {name}…", { name: told(images[0].name) }), { id: "open", duration: Number.POSITIVE_INFINITY });
    const { good, bad } = await openAll(images, pictureFrom);
    if (good.length) {
      set((now) => ({ files: [...now.files.filter(({ id }) => !id.startsWith("/samples/")), ...good.map((one) => ({ ...one, key: newId() }))] }));
      toast.success(plural(good.length, "{count} image added", "{count} images added"), { id: "open", action: { label: t("Undo"), onClick: work.undo } });
    }
    tellAll(bad, !good.length);
  };
  const intake = useIntake({ accept: `${pictureEndings},${pdfs}`, multiple: true, paste: true, dropText: t("Drop images here"), onFiles: (found) => void add(found) });

  const keys = files.map(({ key }) => key);
  const sort = useSort({ list, keys, onMove: (moving, to) => set((now) => ({ files: movedTo(now.files, ({ key }) => key, moving, to) })) });
  const look: PicturePage = { paper, way, margin: margins[margin] };
  const pages = files.map(({ width, height, dpi }) => {
    const points = inchesPerDot(dpi) * 72;
    return picturePage({ width: width * points, height: height * points }, look);
  });
  const size = files.reduce((sum, one) => sum + one.size, 0);
  const job: Job | null = files.length ? { do: "pictures", pictures: files.map(({ id, name: file, kind }) => ({ id, name: file, kind })), look } : null;
  const result = useResult(job, begun && size <= lightEnough);
  const suggested = files.length === 1 ? stemOf(files[0].name) : stemOf(t("images.pdf"));
  useOpenWork(slug, onDesk.id, job, `${name || suggested}.pdf`, false);
  const step = (index: number, by: number) => set((now) => ({ files: movedTo(now.files, ({ key }) => key, [now.files[index].key], index + by) }));
  const drop = (key: string) => {
    const gone = files.find((one) => one.key === key);
    set((now) => ({ files: now.files.filter((one) => one.key !== key) }));
    toast(t("Removed {name}", { name: told(gone?.name ?? "") }), { id: "open", action: { label: t("Undo"), onClick: work.undo } });
  };
  const held = files.find(({ key }) => key === sort.drag?.keys[0]);

  return (
    <Bench
      slug={slug}
      about={<span data-user-content="">{plural(files.length, "{count} image", "{count} images")}</span>}
      history={work}
      intake={intake}
      open="Add images"
      page={wide}
      bar={
        <button type="button" className="btn small" disabled={files.length < 2} onClick={() => set((now) => ({ files: [...now.files].sort((a, b) => a.name.localeCompare(b.name, locale(), { numeric: true })) }))}>
          Sort by name
        </button>
      }
      options={
        <>
          <Group title="Page size" hint={paper === "fit" ? "Each page is as large as its image." : undefined}>
            <Choices
              label="Page size"
              value={paper}
              choices={[
                { value: "a4", label: "A4" },
                { value: "letter", label: "Letter", name: t("US Letter (8.5 × 11 in)") },
                { value: "legal", label: "Legal", name: t("US Legal (8.5 × 14 in)") },
                { value: "fit", label: "Fit image" },
              ]}
              onChange={(next) => set({ paper: next })}
            />
          </Group>
          {paper === "fit" ? null : (
            <Group title="Orientation" hint="Auto turns the page the way each image lies.">
              <Choices
                label="Orientation"
                value={way}
                choices={[
                  { value: "auto", label: "Auto" },
                  { value: "portrait", label: "Portrait" },
                  { value: "landscape", label: "Landscape" },
                ]}
                onChange={(next) => set({ way: next })}
              />
            </Group>
          )}
          <Group title="Margin">
            <Choices
              label="Margin"
              value={margin}
              choices={[
                { value: "none", label: "None" },
                { value: "small", label: "Small" },
                { value: "large", label: "Large" },
              ]}
              onChange={(next) => set({ margin: next })}
            />
          </Group>
        </>
      }
      slip={
        <Slip
          tool={slug}
          after={pagesWord(files.length)}
          result={result}
          name={name}
          suggested={suggested}
          onName={(next) => work.amend((now) => ({ ...now, name: next }))}
          ending="pdf"
          blocked={files.length ? undefined : t("Add at least one JPG or PNG image.")}
        />
      }
    >
      <Pages
        list={list}
        sort={sort}
        bare
        paper={{ id: "", pages: pages.map(({ page }) => page) }}
        cells={files.map(({ key }, page) => ({ key, page }))}
        label={(_, index) => t("Page {page}: {name}", { page: index + 1, name: files[index].name })}
        over={({ key }, index) => {
          const { page, at } = pages[index];
          const item = files.find((one) => one.key === key);
          return item ? (
            <span className="picture-on-page" style={{ left: `${(at.x / page.width) * 100}%`, bottom: `${(at.y / page.height) * 100}%`, width: `${(at.width / page.width) * 100}%`, height: `${(at.height / page.height) * 100}%` }}>
              <Picture item={item} />
            </span>
          ) : null;
        }}
        foot={({ key }, index) => (
          <>
            <button type="button" className="icon-btn" disabled={index === 0} aria-label={t("Move {name} earlier", { name: files[index].name })} title={t("Move {name} earlier", { name: files[index].name })} onClick={() => step(index, -1)}>
              <ArrowLeft size={17} className="flips" aria-hidden="true" />
            </button>
            <span className="foot-name" dir="auto" data-user-content="" title={files[index].name}>
              {files[index].name}
            </span>
            <button type="button" className="icon-btn" disabled={index === files.length - 1} aria-label={t("Move {name} later", { name: files[index].name })} title={t("Move {name} later", { name: files[index].name })} onClick={() => step(index, 1)}>
              <ArrowRight size={17} className="flips" aria-hidden="true" />
            </button>
            <button type="button" className="icon-btn" aria-label={t("Remove {name}", { name: files[index].name })} title={t("Remove {name}", { name: files[index].name })} onClick={() => drop(key)}>
              <X size={17} aria-hidden="true" />
            </button>
          </>
        )}
      />
      <button type="button" className="add-place" onClick={intake.pick}>
        <FilePlus2 size={22} aria-hidden="true" />
        <span>{files.length ? "Add more images" : "Add images"}</span>
      </button>
      <Ghost sort={sort} total={files.length} label={held ? (sort.drag?.to === placeAmong(keys, [held.key]) ? t("“{name}” stays where it is", { name: told(held.name) }) : t("“{name}” becomes page {position}", { name: held.name, position: (sort.drag?.to ?? 0) + 1 })) : ""}>
        {held ? (
          <span className="sheet" style={{ aspectRatio: `${held.width} / ${held.height}` }}>
            <Picture item={held} />
          </span>
        ) : null}
      </Ghost>
    </Bench>
  );
}
