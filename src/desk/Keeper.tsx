"use client";
// Reads the desk from this device when the site opens, and writes it down when something changes.
import { useEffect, useRef } from "react";
import { t } from "@/i18n";
import { toast, useDraft } from "@/kit";
import { type Desk, untouched } from "./desk";
import { mark } from "./early";
import { deskName, markReady, restoreDesk, sweep, useDesk, useRefuses } from "./store";

/** Said wherever somebody might count on a file that this browser did not take. */
export const notKept = "This browser cannot keep everything on the desk. Save what you need before you close the page.";

export function DeskKeeper() {
  const desk = useDesk();
  const refuses = useRefuses();
  const { ready, refused, forget } = useDraft<Desk>(deskName, desk === untouched ? null : desk, restoreDesk, 1);
  const last = useRef(desk);
  useEffect(() => {
    if (!ready && !refused) return;
    markReady();
    delete document.documentElement.dataset.desk;
  }, [ready, refused]);
  useEffect(() => {
    // An empty desk has nothing to keep, and that alone would leave the one before in its place.
    if (desk === untouched && last.current !== untouched) void forget();
    last.current = desk;
    if (!ready) return;
    try {
      if (desk === untouched) localStorage.removeItem(mark);
      else localStorage.setItem(mark, "own");
    } catch {
      // Then the samples show for a moment.
    }
  }, [ready, desk, forget]);
  useEffect(() => {
    if (!ready) return;
    const timer = setTimeout(() => void sweep().catch(() => undefined), 4_000);
    return () => clearTimeout(timer);
  }, [ready]);
  useEffect(() => {
    if (refuses) toast.error(t(notKept), { id: "refuses" });
  }, [refuses]);
  return null;
}
