"use client";
// What this site keeps in this browser, and the button that clears it.
import { Trash2 } from "lucide-react";
import { useState } from "react";
import { clearDesk, untouched, useDesk, useReady } from "@/desk/store";
import { plural, t } from "@/i18n";
import { readableSize, toast } from "@/kit";
import { useLocale } from "@/use-locale";

export function Kept() {
  useLocale();
  const desk = useDesk();
  const ready = useReady();
  const [busy, setBusy] = useState(false);
  const settings = new Set(desk.work.map(({ tool }) => tool)).size;
  // Pictures wait in the lists of the tools that use them.
  const pictures = new Map(
    desk.work.flatMap(({ value }) => {
      const { files = [], picture } = (value ?? {}) as { files?: { id: string; name?: string; size?: number; paper?: unknown }[]; picture?: { id: string; name?: string; size?: number } };
      return [...files.filter((one) => !one.paper), ...(picture ? [picture] : [])].filter(({ id }) => !id.startsWith("/samples/")).map((one) => [one.id, one] as const);
    }),
  );
  const files = [...desk.tray, ...pictures.values()];
  const clear = async () => {
    setBusy(true);
    try {
      const back = await clearDesk();
      toast(t("The saved work is cleared."), { action: { label: t("Undo"), onClick: () => void back().catch(() => undefined) } });
    } catch {
      toast.error(t("The browser did not let the saved work be cleared. Try it in the settings of your browser."));
    }
    setBusy(false);
  };
  return (
    <div className="kept">
      <h2>What is kept right now</h2>
      {!ready ? (
        <p>Looking…</p>
      ) : desk === untouched ? (
        <p>Nothing. The desk only has the samples on it.</p>
      ) : (
        <ul data-user-content="">
          {files.map(({ id, name, size }) => (
            <li key={id}>
              <span>{name}</span>
              <span>{size ? readableSize(size) : ""}</span>
            </li>
          ))}
          <li>
            <span>{settings ? plural(settings, "Settings of {count} tool", "Settings of {count} tools") : t("Which file lies on the desk")}</span>
          </li>
        </ul>
      )}
      <button type="button" className="btn" disabled={busy || !ready || desk === untouched} onClick={() => void clear()}>
        <Trash2 size={18} aria-hidden="true" />
        Clear saved work
      </button>
    </div>
  );
}
