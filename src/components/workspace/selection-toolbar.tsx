"use client";

import { t } from "@/i18n";
import { useLocale } from "@/use-locale";
import { Message } from "@/components/workspace/message";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { type UiMessage, errorMessage } from "@/lib/files";
import { formatPageSelection, parsePageSelection } from "@/lib/pdf/ranges";

export interface SelectionToolbarProps {
  pageCount: number;
  selected: ReadonlySet<number>;
  onSelectAll: () => void;
  onClear: () => void;
  onInvert: () => void;
  onReplace: (indices: number[]) => void;
  verb?: string;
}

export function SelectionToolbar({
  pageCount,
  selected,
  onSelectAll,
  onClear,
  onInvert,
  onReplace,
  verb = "selected",
}: SelectionToolbarProps) {
  useLocale();
  const [range, setRange] = useState(() => formatPageSelection(selected));
  const [error, setError] = useState<UiMessage | null>(null);
  const [focused, setFocused] = useState(false);
  const [prevSelected, setPrevSelected] = useState(selected);

  // Mirror the visual selection into the text box while the user isn't typing in it.
  if (selected !== prevSelected) {
    setPrevSelected(selected);
    if (!focused) {
      setRange(formatPageSelection(selected));
      setError(null);
    }
  }

  const apply = () => {
    try {
      const next = range.trim() ? parsePageSelection(range, pageCount) : [];
      // Leaving the box without a change must not count as one: it threw away a finished result, so a click
      // on Download right after touching the box never landed.
      const same = next.length === selected.size && next.every((i) => selected.has(i));
      if (!same) {
        if (next.length > 0) onReplace(next);
        else onClear();
      }
      setError(null);
    } catch (e) {
      setError(errorMessage(e, "Invalid page range."));
    }
  };

  return (
    <div className="flex flex-col gap-3 rounded-xl border bg-card p-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex flex-wrap items-center gap-2">
        <span className="mr-1 text-sm font-medium tabular-nums">
          <span translate="no" className="text-primary">
            {t(verb === "selected" ? "{count} of {total} selected" : "{count} of {total} marked for deletion", {
              count: selected.size, total: pageCount,
            })}
          </span>
        </span>
        <Button variant="outline" size="sm" onClick={onSelectAll}>
          All
        </Button>
        <Button variant="outline" size="sm" onClick={onClear} disabled={selected.size === 0}>
          None
        </Button>
        <Button variant="outline" size="sm" onClick={onInvert}>
          Invert
        </Button>
      </div>
      <form
        className="flex min-w-0 flex-col gap-1 sm:w-72"
        onSubmit={(e) => {
          e.preventDefault();
          apply();
        }}
      >
        <div className="flex gap-2">
          <Input
            dir="ltr"
            value={range}
            onChange={(e) => setRange(e.target.value)}
            onFocus={() => setFocused(true)}
            onBlur={() => {
              setFocused(false);
              apply();
            }}
            placeholder="e.g. 1-3, 5, 8-"
            aria-label="Pages to select"
            aria-invalid={Boolean(error)}
            className="h-8"
          />
          <Button type="submit" size="sm" variant="secondary" className="h-8">
            Apply
          </Button>
        </div>
        {error && <p className="text-xs text-destructive"><Message value={error} /></p>}
      </form>
    </div>
  );
}
