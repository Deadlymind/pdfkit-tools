"use client";

import { plural, t } from "@/i18n";
import { useLocale } from "@/use-locale";
import { Message } from "@/components/workspace/message";
import { useId } from "react";

import { Input } from "@/components/ui/input";
import { OptionGroup, Segmented } from "@/components/workspace/shell";
import { type UiMessage, errorMessage } from "@/lib/files";
import { parsePageSelection } from "@/lib/pdf/ranges";

export interface PageScopeValue {
  mode: "all" | "custom";
  range: string;
}

export const DEFAULT_SCOPE: PageScopeValue = { mode: "all", range: "" };

/** Resolves a scope to zero-based page indices, or an error message. */
export function resolveScope(
  scope: PageScopeValue,
  pageCount: number,
): { pages: number[]; error: null } | { pages: null; error: UiMessage } {
  if (scope.mode === "all") {
    return { pages: Array.from({ length: pageCount }, (_, i) => i), error: null };
  }
  try {
    return { pages: parsePageSelection(scope.range, pageCount), error: null };
  } catch (e) {
    return { pages: null, error: errorMessage(e, "Invalid page range.") };
  }
}

export function PageScopePicker({
  value,
  onChange,
  pageCount,
  error,
  label = "Apply to",
}: {
  value: PageScopeValue;
  onChange: (value: PageScopeValue) => void;
  pageCount: number;
  error?: UiMessage | null;
  label?: string;
}) {
  useLocale();
  const id = useId();
  return (
    <OptionGroup label={label} htmlFor={value.mode === "custom" ? id : undefined}>
      <Segmented
        name={`${id}-scope`}
        value={value.mode}
        onChange={(mode) => onChange({ ...value, mode })}
        options={[
          { value: "all", label: <span translate="no">{plural(pageCount, "All pages ({count})", "All {count} pages")}</span> },
          { value: "custom", label: "Custom pages" },
        ]}
      />
      {value.mode === "custom" && (
        <div className="space-y-1">
          <Input
            id={id}
            value={value.range}
            onChange={(e) => onChange({ ...value, range: e.target.value })}
            dir="ltr"
            placeholder={pageCount === 1 ? t("e.g. 1") : t("e.g. 2-{count}", { count: pageCount })}
            aria-invalid={Boolean(error)}
          />
          {error ? (
            <p className="text-xs text-destructive"><Message value={error} /></p>
          ) : (
            <p className="text-xs text-muted-foreground">Use commas and hyphens, e.g. 1-3, 7, 10-</p>
          )}
        </div>
      )}
    </OptionGroup>
  );
}
