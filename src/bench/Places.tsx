"use client";
// A small page on which somebody points at the place for a number or a stamp.
import { useId } from "react";
import { type Corner, corners } from "@/engine/place";
import { t } from "@/i18n";
import { useLocale } from "@/use-locale";

const names: Record<Corner, string> = {
  "top-left": "Top left",
  "top-center": "Top centre",
  "top-right": "Top right",
  "middle-left": "Middle left",
  center: "Centre",
  "middle-right": "Middle right",
  "bottom-left": "Bottom left",
  "bottom-center": "Bottom centre",
  "bottom-right": "Bottom right",
};
export function Places({ value, only, onChange }: { value: Corner | null; only?: readonly Corner[]; onChange: (corner: Corner) => void }) {
  useLocale();
  const name = useId();
  return (
    <div className="places" role="radiogroup" aria-label={t("Position")} dir="ltr">
      {corners.map((corner) =>
        only && !only.includes(corner) ? (
          <span key={corner} />
        ) : (
          <label key={corner} title={t(names[corner])}>
            <input type="radio" name={name} value={corner} checked={value === corner} onChange={() => onChange(corner)} aria-label={t(names[corner])} />
            <span />
          </label>
        ),
      )}
    </div>
  );
}
