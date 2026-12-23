"use client";
// Parts that several tools use.
import { KeyRound } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import type { Desk, Paper } from "@/desk/desk";
import { keepOpen, keepWide, openLocked } from "@/desk/store";
import type { Job } from "@/engine/jobs";
import type { Face } from "@/engine/place";
import { rangesOf } from "@/engine/ranges";
import { said, troubleOf } from "@/engine/say";
import { plural, t } from "@/i18n";
import { type Intake, toast, useIntake } from "@/kit";
import { pathOf, toolOf, type ToolSlug } from "@/tools/list";
import { Pictogram } from "@/tools/Pictogram";
import { useLocale } from "@/use-locale";
import { Check, TextField } from "./fields";
import { pagesOf, type Scope } from "./pick";
import { keepMade, layDown } from "./work";

export type BodyProps = { desk: Desk; paper: Paper };

/** Files up to this size are worked out in the background. Larger ones wait for the button. */
export const lightEnough = 25_000_000;

export const pdfs = ".pdf,application/pdf";
/** Takes PDFs for the tools that work on one at a time. */
export function usePdfIntake(): Intake {
  return useIntake({ accept: pdfs, multiple: true, dropText: t("Drop a PDF file here"), onFiles: (files) => void layDown(files) });
}

/** Tells the second half of a double click: the same things once more, right after the first time. */
export function useTwice(): (...what: readonly unknown[]) => boolean {
  const last = useRef<{ what: readonly unknown[]; at: number }>({ what: [], at: Number.NEGATIVE_INFINITY });
  return useCallback((...what) => {
    const before = last.current;
    last.current = { what, at: performance.now() };
    return what.length === before.what.length && what.every((one, index) => one === before.what[index]) && last.current.at - before.at < 600;
  }, []);
}

/* Names */

export const stemOf = (name: string): string => name.replace(/\.[a-z\d]{2,5}$/i, "").trim() || name;
/** "map.pdf" and "rotated.pdf" make "map_rotated". */
export const named = (paper: { name: string }, ending: string): string => `${stemOf(paper.name)}_${stemOf(t(ending))}`;
export const pagesWord = (count: number): string => plural(count, "{count} page", "{count} pages");

/** Chosen pages in words: "Page 3" or "Pages 2-5, 8". */
export function pagesNamed(pages: readonly number[]): string {
  if (pages.length === 1) return t("Page {page}", { page: pages[0] + 1 });
  return t("Pages {range}", { range: rangesOf(pages).map(({ start, end }) => (start === end ? `${start + 1}` : `${start + 1}–${end + 1}`)).join(", ") });
}

export function usePageWidth(tool: ToolSlug, desk: Desk, start: number, min = 110, max = 420): { width: number; min: number; max: number; onChange: (width: number) => void } {
  return { width: desk.wide?.[tool] ?? start, min, max, onChange: (width) => keepWide(tool, width) };
}

export const faceNames: Record<Face, string> = { helvetica: "Sans", "helvetica-bold": "Sans bold", times: "Serif", courier: "Mono" };
export const inks = [
  { value: "#15203f", name: "Ink" },
  { value: "#c3263a", name: "Stamp red" },
  { value: "#24439e", name: "Carbon blue" },
  { value: "#7a8299", name: "Pencil" },
] as const;

/** Which pages a stamp goes on: all, or a list that somebody types. */
export function ScopeField({ scope, count, onChange, label }: { scope: Scope; count: number; onChange: (scope: Scope) => void; label: string }) {
  useLocale();
  const { trouble } = pagesOf(scope, count);
  return (
    <>
      <Check label={label} checked={scope.all} onChange={(all) => onChange({ all, text: scope.text || (count > 1 ? `2-${count}` : "1") })} />
      {scope.all ? null : <TextField label="Pages" value={scope.text} placeholder="1-3, 5, 8-" wrong={trouble && said(trouble)} onChange={(text) => onChange({ all: false, text })} ltr />}
    </>
  );
}

/** Asks for the password of a file. It stays in the memory of this page and is never stored. */
export function PasswordForm({ paper }: { paper: Paper }) {
  const [password, setPassword] = useState("");
  const [wrong, setWrong] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setWrong("");
    const { NeedsPassword, sizesOf, unlock } = await import("@/desk/pdfjs");
    try {
      await unlock(paper.id, password);
      openLocked(paper.id, (await sizesOf(paper.id)).pages);
    } catch (error) {
      setWrong(error instanceof NeedsPassword ? "This password does not open the file. Capital letters count." : said(troubleOf(error)));
      setBusy(false);
    }
  };
  return (
    <form className="refusal" onSubmit={(event) => void submit(event)}>
      <KeyRound size={34} aria-hidden="true" />
      <h2>This PDF needs a password</h2>
      <p>It is used here, on your device, to show the pages. It is not stored.</p>
      <div className="field">
        <label htmlFor="password">Password</label>
        <input id="password" type="password" value={password} autoComplete="off" aria-invalid={Boolean(wrong) || undefined} aria-describedby="password-wrong" onChange={(event) => setPassword(event.target.value)} />
        <p id="password-wrong" className="hint wrong" role="alert">
          {wrong}
        </p>
      </div>
      <button type="submit" className="btn main" disabled={busy}>
        {busy ? "Opening file…" : "Open the PDF"}
      </button>
    </form>
  );
}

const readers: readonly ToolSlug[] = ["pdf-to-image", "pdf-to-text"];
const refusals = {
  hurt: { title: "This PDF is damaged", why: "Its pages can still be shown, but the file is too broken to be changed and saved again.", rest: "You can still save its pages as images, or take its text out." },
  change: {
    title: "This PDF is protected against changes",
    why: "The person who made it has locked it with a password. Remove the protection with the program that made it, then open it here again.",
    rest: "You can still save its pages as images, or take its text out.",
  },
  open: {
    title: "This PDF needs a password",
    why: "A file that is protected like this cannot be changed here. Remove the protection with the program that made it, then open it here again.",
    rest: "If you know the password, you can still save its pages as images, or take its text out.",
  },
} as const;
/** For a file that a tool must not or cannot change: why, and what works instead. */
function Refusal({ why: locked }: { why: keyof typeof refusals }) {
  const { title, why, rest } = refusals[locked];
  return (
    <div className="refusal">
      <h2>{title}</h2>
      <p>{why}</p>
      <p>{rest}</p>
      <div className="row">
        {readers.map((slug) => (
          <Link key={slug} href={pathOf(slug)} prefetch={false} className="btn">
            <Pictogram tool={slug} size={26} />
            <span>{toolOf(slug)?.name}</span>
          </Link>
        ))}
      </div>
    </div>
  );
}

/** Shows the pages, or says why it cannot. */
export function Stage({ paper, reads = false, children }: { paper: Paper; reads?: boolean; children: ReactNode }) {
  if (paper.locked && !reads) return <Refusal why={paper.locked} />;
  if (paper.locked === "open") return <PasswordForm key={paper.id} paper={paper} />;
  return children;
}

/** Notes down what is ready but not saved, so that the next tool can offer to go on with it. */
export function useOpenWork(tool: ToolSlug, on: string, job: Job | null, name: string, touched: boolean): void {
  const now = useRef({ job, name });
  useEffect(() => {
    now.current = { job, name };
  });
  useEffect(() => {
    if (!touched) return;
    return () => {
      const { job: last, name: called } = now.current;
      keepOpen(last ? { tool, on, job: last, name: called } : null);
    };
  }, [tool, on, touched]);
}

/** "Rotate PDF has changes that are not saved. Go on with them." */
export function LeftOver({ tool, desk, paper }: { tool: ToolSlug; desk: Desk; paper: Paper }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const { open } = desk;
  if (!open || open.tool === tool || open.on !== paper.id) return null;
  const from = toolOf(open.tool)?.name ?? "";
  const take = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const { makeJob } = await import("./result");
      const made = await makeJob(open.job);
      await keepMade(made.files[0].bytes, open.name, open.tool);
      keepOpen(null);
    } catch (error) {
      toast.error(said(troubleOf(error)));
    }
    setBusy(false);
  };
  return (
    <div className="left-over">
      <p>{t("Your changes from “{tool}” are not in this file yet.", { tool: t(from) })}</p>
      <button type="button" className="btn small main" disabled={busy} onClick={() => void take()}>
        Add them
      </button>
      <button type="button" className="btn small" onClick={() => router.push(pathOf(open.tool))}>
        Go back
      </button>
      <button type="button" className="btn small" onClick={() => keepOpen(null)}>
        Leave them out
      </button>
    </div>
  );
}
