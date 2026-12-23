"use client";
// The controls in the drawer. One look, one behaviour: every slider has a number beside it, and what is
// typed counts as soon as it makes sense and is put right when the field is left.
import { type CSSProperties, type ReactNode, useEffect, useId, useRef, useState } from "react";
import { locale, t } from "@/i18n";
import { useLocale } from "@/use-locale";

export function Group({ title, children, hint }: { title?: ReactNode; children: ReactNode; hint?: ReactNode }) {
  return (
    <fieldset className="group">
      {title ? <legend>{title}</legend> : null}
      {children}
      {hint ? <p className="hint">{hint}</p> : null}
    </fieldset>
  );
}

export type Choice<T extends string | number> = { value: T; label: ReactNode; /** For readers of the screen, when the label is a drawing. */ name?: string; icon?: ReactNode };
/** Keys next to each other of which one is pressed. */
export function Choices<T extends string | number>({ label, value, choices, onChange, className = "" }: { label: string; value: T; choices: readonly Choice<T>[]; onChange: (value: T) => void; className?: string }) {
  const name = useId();
  return (
    <div className={`choices ${className}`} role="radiogroup" aria-label={t(label)}>
      {choices.map((one) => (
        <label key={one.value} title={one.name}>
          <input type="radio" name={name} value={one.value} checked={one.value === value} onChange={() => onChange(one.value)} aria-label={one.name} />
          <span>
            {one.icon}
            {one.label}
          </span>
        </label>
      ))}
    </div>
  );
}

const digits = (value: number, places: number) => value.toLocaleString(locale(), { maximumFractionDigits: places, useGrouping: false });
/** Reads "12,5" as well as "12.5", and the digits of any script. */
export function numberIn(text: string): number {
  const plain = text
    .replace(/\p{Nd}/gu, (digit) => {
      const code = digit.codePointAt(0) ?? 48;
      let zero = code;
      while (zero > code - 9 && /\p{Nd}/u.test(String.fromCodePoint(zero - 1))) zero -= 1;
      return String(Math.min(9, code - zero));
    })
    .replace(/[٫,]/g, ".")
    .replace(/[−–]/g, "-")
    .replace(/[^\d.-]/g, "");
  return plain ? Number.parseFloat(plain) : Number.NaN;
}

type Numeric = { label: string; value: number; min: number; max: number; step?: number; unit?: string; onChange: (value: number) => void; disabled?: boolean };
/** A number that can be typed key by key. What is out of range waits until the field is left. */
export function NumberField({ label, value, min, max, step = 1, unit, onChange, disabled, id }: Numeric & { /** Of its label. Without one the label is only read out. */ id?: string }) {
  useLocale();
  const places = step < 1 ? 1 : 0;
  const shown = digits(value, places);
  const [draft, setDraft] = useState<string | null>(null);
  const take = (next: number) => {
    const fixed = Math.min(max, Math.max(min, Math.round(next / step) * step));
    onChange(Number(fixed.toFixed(places)));
  };
  return (
    <span className="number">
      <input
        id={id}
        type="text"
        inputMode={min < 0 ? "text" : places ? "decimal" : "numeric"}
        role="spinbutton"
        aria-label={id ? undefined : t(label)}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={value}
        value={draft ?? shown}
        disabled={disabled}
        autoComplete="off"
        onFocus={(event) => event.currentTarget.select()}
        onChange={(event) => {
          setDraft(event.target.value);
          const next = numberIn(event.target.value);
          if (next >= min && next <= max) onChange(Number(next.toFixed(places)));
        }}
        onBlur={() => {
          const next = draft === null ? Number.NaN : numberIn(draft);
          if (Number.isFinite(next)) take(next);
          setDraft(null);
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter") event.currentTarget.blur();
          if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
          event.preventDefault();
          setDraft(null);
          take(value + (event.key === "ArrowUp" ? step : -step) * (event.shiftKey ? 10 : 1));
        }}
      />
      {unit ? <span className="unit">{unit}</span> : null}
    </span>
  );
}

export function Slider({ label, value, min, max, step = 1, unit, onChange, disabled }: Numeric) {
  const id = useId();
  return (
    <div className="slider">
      <label htmlFor={id}>{label}</label>
      <NumberField label={label} value={value} min={min} max={max} step={step} unit={unit} onChange={onChange} disabled={disabled} />
      <input id={id} type="range" min={min} max={max} step={step} value={value} disabled={disabled} onChange={(event) => onChange(Number(event.target.value))} style={{ "--share": `${((value - min) / (max - min)) * 100}%` } as CSSProperties} />
    </div>
  );
}

/** A number without a slider, where the range is wide. */
export function Count(props: Numeric) {
  const id = useId();
  return (
    <div className="slider">
      <label htmlFor={id}>{props.label}</label>
      <NumberField {...props} id={id} />
    </div>
  );
}

export function Check({ label, checked, onChange, hint, disabled }: { label: ReactNode; checked: boolean; onChange: (checked: boolean) => void; hint?: ReactNode; disabled?: boolean }) {
  const id = useId();
  return (
    <div className="check">
      <input id={id} type="checkbox" checked={checked} disabled={disabled} onChange={(event) => onChange(event.target.checked)} aria-describedby={hint ? `${id}-hint` : undefined} />
      <label htmlFor={id}>{label}</label>
      {hint ? (
        <p id={`${id}-hint`} className="hint">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export function Select<T extends string>({ label, value, choices, onChange }: { label: ReactNode; value: T; choices: readonly { value: T; label: string }[]; onChange: (value: T) => void }) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <select id={id} value={value} onChange={(event) => onChange(event.target.value as T)}>
        {choices.map((one) => (
          <option key={one.value} value={one.value}>
            {one.label}
          </option>
        ))}
      </select>
    </div>
  );
}

export function TextField({ label, value, onChange, hint, wrong, placeholder, maxLength = 400, area, ltr }: { label: ReactNode; value: string; onChange: (value: string) => void; hint?: ReactNode; wrong?: string; placeholder?: string; maxLength?: number; area?: boolean; ltr?: boolean }) {
  const id = useId();
  const shared = {
    id,
    value,
    maxLength,
    placeholder,
    dir: ltr ? "ltr" : "auto",
    autoComplete: "off",
    "aria-invalid": Boolean(wrong) || undefined,
    "aria-describedby": wrong || hint ? `${id}-hint` : undefined,
    onChange: (event: { target: { value: string } }) => onChange(event.target.value),
  } as const;
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {area ? <textarea {...shared} rows={2} /> : <input type="text" {...shared} />}
      {wrong || hint ? (
        <p id={`${id}-hint`} className={wrong ? "hint wrong" : "hint"} role={wrong ? "status" : undefined}>
          {wrong || hint}
        </p>
      ) : null}
    </div>
  );
}

const whole = (text: string): string | undefined => {
  const found = /^#?([\da-f]{6})$/i.exec(text.trim()) ?? /^#?([\da-f])([\da-f])([\da-f])$/i.exec(text.trim());
  if (!found) return undefined;
  return `#${found[2] ? [1, 2, 3].map((part) => found[part].repeat(2)).join("") : found[1]}`.toLowerCase();
};
export function Colour({ label, value, presets, onChange }: { label: string; value: string; presets: readonly { value: string; name: string }[]; onChange: (value: string) => void }) {
  const id = useId();
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <div className="colour">
      <label htmlFor={id}>{label}</label>
      <div className="colour-row">
        {presets.map((one) => (
          <button key={one.value} type="button" className="swatch" style={{ background: one.value }} aria-label={t(one.name)} title={t(one.name)} aria-pressed={one.value === value} onClick={() => onChange(one.value)} />
        ))}
        <input type="color" className="swatch" value={value} aria-label={t("Pick any colour")} title={t("Pick any colour")} onChange={(event) => onChange(event.target.value)} />
        <input
          id={id}
          type="text"
          className="hex"
          dir="ltr"
          value={draft ?? value}
          maxLength={7}
          autoComplete="off"
          spellCheck={false}
          onChange={(event) => {
            setDraft(event.target.value);
            // Three digits may be the first half of six, so they count when the field is left.
            const next = event.target.value.replace("#", "").trim().length === 6 ? whole(event.target.value) : undefined;
            if (next) onChange(next);
          }}
          onBlur={() => {
            const next = draft === null ? undefined : whole(draft);
            if (next) onChange(next);
            setDraft(null);
          }}
        />
      </div>
    </div>
  );
}

/** A button that opens a small sheet next to it. The sheet never leaves the window. */
export function Popup({ button, className = "", label, title, children, wide, disabled }: { button: ReactNode; className?: string; label?: string; title?: string; children: (close: () => void) => ReactNode; wide?: boolean; disabled?: boolean }) {
  const id = useId();
  const opener = useRef<HTMLButtonElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const place = () => {
      const from = opener.current?.getBoundingClientRect();
      const to = sheet.current;
      if (!from || !to) return;
      const { offsetWidth: width, offsetHeight: height } = to;
      const below = from.bottom + 6 + height <= window.innerHeight - 8;
      const above = from.top - 6 - height >= 8;
      const start = document.documentElement.dir === "rtl" ? from.right - width : from.left;
      to.style.left = `${Math.min(Math.max(8, start), Math.max(8, window.innerWidth - width - 8))}px`;
      to.style.top = `${below || !above ? Math.max(8, Math.min(from.bottom + 6, window.innerHeight - height - 8)) : from.top - 6 - height}px`;
      to.style.visibility = "visible";
    };
    place();
    const size = new ResizeObserver(place);
    if (sheet.current) size.observe(sheet.current);
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, { passive: true });
    return () => {
      size.disconnect();
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place);
    };
  }, [open]);
  return (
    <>
      <button ref={opener} type="button" className={className} popoverTarget={id} aria-label={label} title={title} aria-expanded={open} disabled={disabled}>
        {button}
      </button>
      <div ref={sheet} id={id} popover="auto" className={`popup${wide ? " wide" : ""}`} onToggle={(event) => setOpen(event.newState === "open")}>
        {open ? children(() => document.getElementById(id)?.hidePopover()) : null}
      </div>
    </>
  );
}
