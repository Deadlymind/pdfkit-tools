"use client";
// The bench that all tools share: tools at the left, pages in the middle, the drawer with the settings at the
// right, and at its foot the slip with what comes out. On a phone the drawer opens from below.
import { ChevronDown, FilePlus2, FileText, FolderOpen, Redo2, SlidersHorizontal, Undo2, X } from "lucide-react";
import Link from "next/link";
import { type CSSProperties, type ReactNode, useEffect, useRef, useState } from "react";
import { type Paper, samples } from "@/desk/desk";
import { dropPaper, layOnDesk, useDesk } from "@/desk/store";
import { plural, t } from "@/i18n";
import { type History, type Intake, readableSize, toast, useCommands } from "@/kit";
import { categories, pathOf, toolOf, tools, type ToolSlug } from "@/tools/list";
import { Pictogram } from "@/tools/Pictogram";
import { useLocale } from "@/use-locale";
import { Popup } from "./fields";

function Rail({ slug }: { slug: ToolSlug }) {
  return (
    <nav className="rail" aria-label="All tools">
      {categories.map(({ id, label }) => (
        <div key={id} className="rail-group">
          <p>{label}</p>
          <ul>
            {tools
              .filter(({ category }) => category === id)
              .map((tool) => (
                <li key={tool.slug}>
                  <Link href={pathOf(tool.slug)} prefetch={false} aria-current={tool.slug === slug ? "page" : undefined} title={tool.name}>
                    <Pictogram tool={tool.slug} size={28} />
                    <span>{tool.name}</span>
                  </Link>
                </li>
              ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}

export const pagesAndSize = (pages: number, size: number): string => t("{pages}, {size}", { pages: plural(pages, "{count} page", "{count} pages"), size: readableSize(size) });

/** The paper on the desk, and the ones beside it. */
function Tray({ paper, onPick }: { paper: Paper; onPick: () => void }) {
  const desk = useDesk();
  const all = [...desk.tray, samples.book, samples.letter];
  return (
    <Popup
      className="tray-button"
      wide
      button={
        <>
          <FileText size={19} aria-hidden="true" />
          <span className="tray-name" data-user-content="">
            {paper.name}
          </span>
          <ChevronDown size={16} aria-hidden="true" />
        </>
      }
      title="Files on this desk"
    >
      {(close) => (
        <div className="tray">
          <p className="popup-title">Files on this desk</p>
          <ul>
            {all.map((one) => (
              <li key={one.id} aria-current={one.id === paper.id || undefined}>
                <button
                  type="button"
                  className="tray-file"
                  onClick={() => {
                    layOnDesk(one.id);
                    close();
                  }}
                >
                  <span data-user-content="">{one.name}</span>
                  <small>
                    {one.sample ? <em>Sample</em> : one.made ? <em>{toolOf(one.made)?.name}</em> : null}
                    <span data-user-content="">{one.pages.length ? pagesAndSize(one.pages.length, one.size) : readableSize(one.size)}</span>
                  </small>
                </button>
                {one.sample ? null : (
                  <button
                    type="button"
                    className="icon-btn"
                    aria-label={t("Remove {name}", { name: one.name })}
                    title={t("Remove {name}", { name: one.name })}
                    onClick={() => {
                      const back = dropPaper(one.id);
                      toast(t("Removed {name}", { name: one.name }), { id: "open", action: { label: t("Undo"), onClick: back } });
                    }}
                  >
                    <X size={17} aria-hidden="true" />
                  </button>
                )}
              </li>
            ))}
          </ul>
          <button
            type="button"
            className="btn"
            onClick={() => {
              close();
              onPick();
            }}
          >
            <FolderOpen size={18} aria-hidden="true" />
            Open a PDF
          </button>
        </div>
      )}
    </Popup>
  );
}

export type BenchProps = {
  slug: ToolSlug;
  /** The paper on the desk, for tools that work on one. */
  paper?: Paper;
  /** What stands in its place for tools with a list of their own. */
  about?: ReactNode;
  history: Pick<History<unknown>, "undo" | "redo" | "canUndo" | "canRedo">;
  intake: Intake;
  /** The word on the button that brings files in. */
  open?: string;
  /** The width of a page on the desk, in pixels. */
  page?: { width: number; min: number; max: number; onChange: (width: number) => void };
  /** More buttons above the pages. */
  bar?: ReactNode;
  children: ReactNode;
  options: ReactNode;
  slip: ReactNode;
};

export function Bench({ slug, paper, about, history, intake, open = "Open a PDF", page, bar, children, options, slip }: BenchProps) {
  useLocale();
  const tool = toolOf(slug);
  const [drawer, setDrawer] = useState(false);
  const { undo, redo, canUndo, canRedo } = history;
  useCommands([
    { id: "undo", title: t("Undo"), group: t("Edit"), keys: "mod+z", run: undo, when: canUndo },
    { id: "redo", title: t("Redo"), group: t("Edit"), keys: ["mod+shift+z", "mod+y"], run: redo, when: canRedo },
    { id: "open", title: t(open), group: t("File"), keys: "mod+o", run: intake.pick },
    { id: "drawer", title: t("Close"), keys: "escape", run: () => setDrawer(false), when: drawer, onlyKeys: true },
  ]);
  // On a phone the open settings cover more than half of the window. What they change has to be in sight above them.
  const above = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const bar = above.current;
    if (!drawer || !bar) return;
    // The bar stays under the header of the site from there on, and the pages begin right below it.
    const way = bar.getBoundingClientRect().top - Number.parseFloat(getComputedStyle(bar).top);
    if (way > 0) window.scrollBy({ top: way, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
  }, [drawer]);
  return (
    <div className="bench" data-bench="" data-tool={slug}>
      {intake.field}
      <Rail slug={slug} />
      <div className="bench-desk">
        <header className="bench-head">
          <h1>{tool?.headline}</h1>
          <p>{tool?.tagline}</p>
        </header>
        <div className="bench-bar" ref={above}>
          <div className="bar-file">
            {paper ? (
              <>
                <Tray paper={paper} onPick={intake.pick} />
                <span className="bar-facts" data-user-content="">
                  {paper.pages.length ? pagesAndSize(paper.pages.length, paper.size) : readableSize(paper.size)}
                </span>
              </>
            ) : (
              <span className="bar-facts">{about}</span>
            )}
          </div>
          <button type="button" className="btn small open-button" onClick={intake.pick}>
            <FilePlus2 size={17} aria-hidden="true" />
            <span>{open}</span>
          </button>
          {bar}
          <div className="bar-end">
            {page ? (
              <label className="page-size">
                <span className="hidden-text">Page size</span>
                <input type="range" min={page.min} max={page.max} step={10} value={page.width} onChange={(event) => page.onChange(Number(event.target.value))} style={{ "--share": `${((page.width - page.min) / (page.max - page.min)) * 100}%` } as CSSProperties} title="Page size" />
              </label>
            ) : null}
            <button type="button" className="icon-btn" onClick={undo} disabled={!canUndo} aria-label="Undo" title="Undo">
              <Undo2 size={19} aria-hidden="true" />
            </button>
            <button type="button" className="icon-btn" onClick={redo} disabled={!canRedo} aria-label="Redo" title="Redo">
              <Redo2 size={19} aria-hidden="true" />
            </button>
          </div>
        </div>
        <div className="bench-pages" style={page ? ({ "--page": `${page.width}px` } as CSSProperties) : undefined}>
          {children}
        </div>
      </div>
      <aside className="drawer" aria-label="Settings" data-open={drawer || undefined}>
        <button type="button" className="btn drawer-button" aria-expanded={drawer} aria-controls="settings" onClick={() => setDrawer(!drawer)}>
          {drawer ? <ChevronDown size={19} aria-hidden="true" /> : <SlidersHorizontal size={19} aria-hidden="true" />}
          <span>{drawer ? "Close" : "Settings"}</span>
        </button>
        <div className="drawer-body" id="settings">
          {options}
        </div>
        {slip}
      </aside>
    </div>
  );
}
