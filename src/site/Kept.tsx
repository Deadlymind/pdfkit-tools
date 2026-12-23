"use client";
// What this site keeps in this browser, and the button that clears it.
import { Trash2 } from "lucide-react";
import { useState } from "react";
import { filesOn, untouched } from "@/desk/desk";
import { notKept } from "@/desk/Keeper";
import { clearDesk, useDesk, useReady, useRefuses } from "@/desk/store";
import { plural, t } from "@/i18n";
import { readableSize, toast } from "@/kit";
import { useLocale } from "@/use-locale";

/** Longer lists end with the number of the other files. */
const most = 20;

export function Kept() {
  useLocale();
  const desk = useDesk();
  const ready = useReady();
  const refuses = useRefuses();
  const [busy, setBusy] = useState(false);
  const settings = new Set(desk.work.map(({ tool }) => tool)).size;
  const files = filesOn(desk);
  const more = files.length - most;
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
          {(more > 1 ? files.slice(0, most) : files).map(({ id, name, size }) => (
            <li key={id}>
              <span>
                <bdi>{name}</bdi>
              </span>
              <span>{readableSize(size)}</span>
            </li>
          ))}
          {more > 1 ? (
            <li>
              <span>{plural(more, "{count} more file", "{count} more files")}</span>
              <span>{readableSize(files.slice(most).reduce((sum, { size }) => sum + size, 0))}</span>
            </li>
          ) : null}
          <li>
            <span>{settings ? plural(settings, "Settings of {count} tool", "Settings of {count} tools") : t("Which file lies on the desk")}</span>
          </li>
        </ul>
      )}
      {refuses ? <p>{notKept}</p> : null}
      <button type="button" className="btn" disabled={busy || !ready || desk === untouched} onClick={() => void clear()}>
        <Trash2 size={18} aria-hidden="true" />
        Clear saved work
      </button>
    </div>
  );
}
