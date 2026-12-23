"use client";
// Quick ways to choose pages, and a field for those who know their numbers.
import { useState } from "react";
import { formatPageSelection, parsePageSelection } from "@/engine/ranges";
import { said, troubleOf } from "@/engine/say";
import { t } from "@/i18n";
import { useLocale } from "@/use-locale";
import { TextField } from "./fields";
import { even, everything, odd, others } from "./pick";

export function PickButtons({ count, picked, onPick }: { count: number; picked: readonly number[]; onPick: (pages: number[]) => void }) {
  useLocale();
  // While somebody types, the text is theirs. As soon as pages are clicked, it follows them.
  const [draft, setDraft] = useState<{ text: string; made: string } | null>(null);
  const now = formatPageSelection(picked);
  const text = draft && draft.made === now ? draft.text : now;
  let wrong: string | undefined;
  if (text.trim()) {
    try {
      parsePageSelection(text, count);
    } catch (error) {
      wrong = said(troubleOf(error));
    }
  }
  const type = (next: string) => {
    let pages = [...picked];
    try {
      pages = next.trim() ? parsePageSelection(next, count) : [];
      onPick(pages);
    } catch {
      // Half a number is no answer yet.
    }
    setDraft({ text: next, made: formatPageSelection(pages) });
  };
  const quick: [string, number[]][] = [
    ["All", everything(count)],
    ["None", []],
    ["Odd", odd(count)],
    ["Even", even(count)],
    ["Invert", others(picked, count)],
  ];
  return (
    <>
      <div className="quick">
        {quick.map(([label, pages]) => (
          <button key={label} type="button" className="btn small" onClick={() => onPick(pages)}>
            {label}
          </button>
        ))}
      </div>
      <TextField label="Page numbers" value={text} placeholder={t("e.g. 1-3, 5, 8-")} wrong={wrong} hint={<span data-user-content="">{t("{count} of {total} selected", { count: picked.length, total: count })}</span>} onChange={type} ltr />
    </>
  );
}
