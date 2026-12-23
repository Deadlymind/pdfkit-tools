"use client";
// The slip at the foot of the drawer: what comes out, how large it is, and the one button that saves it.
import { Download, LoaderCircle, PackageOpen } from "lucide-react";
import { type ReactNode, useState } from "react";
import { isStopped } from "@/desk/work";
import type { Note } from "@/engine/copy";
import type { Made } from "@/engine/jobs";
import { said, told, troubleOf } from "@/engine/say";
import { locale, plural, t } from "@/i18n";
import { fileName, readableSize, save, SendMenu, toast, useCommands } from "@/kit";
import { useArriving } from "@/desk/store";
import { tools, type ToolSlug } from "@/tools/list";
import { Pictogram } from "@/tools/Pictogram";
import { useLocale } from "@/use-locale";
import { Popup } from "./fields";
import { useTwice } from "./parts";
import type { Result } from "./result";
import { useCarry } from "./work";

/** What somebody should know about the new file, because the old one had it. */
const warnings: Record<Note, string> = {
  signature: "This PDF is signed. The signature becomes invalid, because the file changes.",
  tags: "Its notes for screen readers are not carried over.",
  attachments: "Files attached to the PDF are left out.",
  "script-form": "Its form was made with Adobe LiveCycle. Some programs may show it without its scripts.",
};
const endings = {
  pdf: { type: "application/pdf", words: "Download PDF" },
  zip: { type: "application/zip", words: "Download ZIP" },
  txt: { type: "text/plain", words: "Download text" },
  png: { type: "image/png", words: "Download PNG" },
  jpg: { type: "image/jpeg", words: "Download JPG" },
  webp: { type: "image/webp", words: "Download WebP" },
} as const;
export type Ending = keyof typeof endings;

/** Every tool that starts from a PDF. */
const next = tools.filter(({ slug }) => slug !== "jpg-to-pdf");

export type SlipProps = {
  tool: ToolSlug;
  before?: { pages: number; size: number };
  /** What comes out, known before it is made: "5 pages" or "3 files". */
  after?: string;
  result: Result;
  /** The name somebody typed, without its ending. Empty means the suggested one. */
  name: string;
  suggested: string;
  onName: (name: string) => void;
  ending: Ending;
  /** Why there is nothing to save yet. */
  blocked?: string;
  /** Puts together what is saved, when it is more than the first file. */
  pack?: (made: Made) => Blob;
  /** What the tool itself has to say about the new file. */
  children?: ReactNode;
};

export function Slip({ tool, before, after, result, name, suggested, onName, ending, blocked: missing, pack, children }: SlipProps) {
  useLocale();
  const arriving = useArriving();
  const blocked = arriving ? t("Opening {name}…", { name: told(arriving) }) : missing;
  const [saved, setSaved] = useState<{ of: Made; at: string } | null>(null);
  const [waiting, setWaiting] = useState(false);
  const carry = useCarry(tool);
  const twice = useTwice();
  const full = fileName(name.trim() || suggested, ending);
  const { made, size, busy, done, trouble } = result;
  const { type, words } = endings[ending];
  const packed = (files: Made): Blob => pack?.(files) ?? new Blob([new Uint8Array(files.files[0].bytes)], { type });

  const download = async () => {
    if (blocked || waiting) return;
    setWaiting(true);
    try {
      const files = await result.get();
      if (twice(files, full)) return;
      save(packed(files), full);
      setSaved({ of: files, at: new Date().toLocaleTimeString(locale(), { hour: "2-digit", minute: "2-digit" }) });
    } catch (error) {
      if (!isStopped(error)) toast.error(said(troubleOf(error)));
    } finally {
      setWaiting(false);
    }
  };
  useCommands([{ id: "save", title: t(words), group: t("File"), keys: "mod+s", run: () => void download(), when: !blocked }]);

  return (
    <div className="slip">
      <div className="slip-more">
        {children}
        <label className="slip-name">
          <span>File name</span>
          <span className="slip-field" dir="ltr">
            <input type="text" value={name} placeholder={suggested} maxLength={120} autoComplete="off" spellCheck={false} onChange={(event) => onName(event.target.value)} />
            <span aria-hidden="true">.{ending}</span>
          </span>
        </label>
        <table className="slip-facts">
          <tbody>
            {before ? (
              <tr>
                <th scope="row">Before</th>
                {/* Without its password nobody knows how many pages a file has. */}
                <td data-user-content="">{before.pages ? plural(before.pages, "{count} page", "{count} pages") : ""}</td>
                <td data-user-content="">{readableSize(before.size)}</td>
              </tr>
            ) : null}
            <tr>
              <th scope="row">{before ? "After" : "Result"}</th>
              <td data-user-content="">{blocked || !after ? "–" : after}</td>
              <td data-user-content="" aria-live="polite">
                {blocked ? "" : size !== undefined ? readableSize(size) : busy ? done.toLocaleString(locale(), { style: "percent" }) : ""}
              </td>
            </tr>
          </tbody>
        </table>
        {made?.notes.map((note) => (
          <p key={note} className="slip-note">
            {warnings[note]}
          </p>
        ))}
        {trouble ? (
          <p className="slip-note bad" role="alert" data-user-content="">
            {said(trouble)}
          </p>
        ) : null}
      </div>
      <div className="slip-act">
        <button type="button" className="btn main slip-save" disabled={Boolean(blocked)} aria-describedby={blocked ? "slip-why" : undefined} aria-busy={waiting || undefined} onClick={() => void download()}>
          {waiting ? <LoaderCircle size={20} className="turning" aria-hidden="true" /> : <Download size={20} aria-hidden="true" />}
          <span>{words}</span>
          {waiting && busy ? <span className="slip-progress" style={{ inlineSize: `${Math.round(Math.max(0.04, done) * 100)}%` }} /> : null}
        </button>
        {blocked ? (
          <p id="slip-why" className="slip-why" data-user-content="">
            {blocked}
          </p>
        ) : null}
      </div>
      {blocked ? null : (
        <div className="slip-next">
          {ending === "pdf" ? (
            <Popup
              className="btn small"
              button={
                <>
                  <PackageOpen size={17} aria-hidden="true" />
                  <span>Use this PDF in…</span>
                </>
              }
            >
              {(close) => (
                <div className="next-tools">
                  <p className="popup-title">Go on with this PDF</p>
                  <ul>
                    {next
                      .filter(({ slug }) => slug !== tool)
                      .map((one) => (
                        <li key={one.slug}>
                          <button
                            type="button"
                            onClick={() => {
                              close();
                              void carry(async () => ({ bytes: (await result.get()).files[0].bytes, name: full }), one.slug);
                            }}
                          >
                            <Pictogram tool={one.slug} size={28} />
                            <span>{one.name}</span>
                          </button>
                        </li>
                      ))}
                  </ul>
                </div>
              )}
            </Popup>
          ) : null}
          <SendMenu like={{ name: full, type }} make={async () => [new File([packed(await result.get())], full, { type })]} className="btn small" iconSize={17} />
        </div>
      )}
      {saved && saved.of === made ? (
        <p className="stamp" role="status">
          <span>Saved</span>
          <time data-user-content="">{saved.at}</time>
        </p>
      ) : null}
    </div>
  );
}
