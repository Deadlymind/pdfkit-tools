"use client";
import { ChevronDown, FileText, FolderOpen, X } from "lucide-react";
import { type Paper, samples } from "@/desk/desk";
import { dropPaper, layOnDesk, useDesk } from "@/desk/store";
import { told } from "@/engine/say";
import { plural, t } from "@/i18n";
import { readableSize, toast } from "@/kit";
import { toolOf } from "@/tools/list";
import { Popup } from "./fields";

export const pagesAndSize = (pages: number, size: number): string => t("{pages}, {size}", { pages: plural(pages, "{count} page", "{count} pages"), size: readableSize(size) });

/** The name of the paper on the desk. It opens the list of all that lie there. */
export function Tray({ paper, onPick }: { paper: Paper; onPick: () => void }) {
  const desk = useDesk();
  const all = [...desk.tray, samples.book, samples.letter];
  return (
    <Popup
      className="tray-button"
      wide
      button={
        <>
          <FileText size={19} aria-hidden="true" />
          <span className="tray-name" dir="auto" data-user-content="">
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
                  <span dir="auto" data-user-content="">
                    {one.name}
                  </span>
                  <small>
                    {one.sample ? <em>Sample</em> : one.locked ? <em>{one.locked === "hurt" ? "Damaged" : "Protected"}</em> : one.made ? <em>{toolOf(one.made)?.name}</em> : null}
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
                      toast(t("Removed {name}", { name: told(one.name) }), { id: "open", action: { label: t("Undo"), onClick: back } });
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
