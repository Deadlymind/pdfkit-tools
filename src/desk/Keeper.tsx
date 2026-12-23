"use client";
// Reads the desk from this device when the site opens, and writes it down when something changes.
import { useEffect } from "react";
import { useDraft } from "@/kit";
import { mark } from "./early";
import { type Desk, markReady, restoreDesk, untouched, useDesk } from "./store";

export const deskName = "desk";

export function DeskKeeper() {
  const desk = useDesk();
  const { ready, refused } = useDraft<Desk>(deskName, desk === untouched ? null : desk, restoreDesk, 1);
  useEffect(() => {
    if (!ready && !refused) return;
    markReady();
    delete document.documentElement.dataset.desk;
  }, [ready, refused]);
  useEffect(() => {
    if (!ready) return;
    try {
      if (desk === untouched) localStorage.removeItem(mark);
      else localStorage.setItem(mark, "own");
    } catch {
      // Then the samples show for a moment.
    }
  }, [ready, desk]);
  return null;
}
