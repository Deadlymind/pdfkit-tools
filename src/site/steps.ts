// The way from tool to tool without a connection. The service worker of the kit keeps every page and its code, but the
// router also asks for the data of the page it goes to. Where that is missing the browser loads the page from the start,
// and what only this visit knows is lost: the way back, a given password, a file that this browser did not take.
import { useEffect } from "react";
import { useOffline } from "@/kit";
import { pathOf, tools } from "@/tools/list";

const steps = ["/", ...tools.map(({ slug }) => pathOf(slug)), "/faq/", "/privacy/"].map((page) => `${page}index.txt`);

async function fetchSteps(): Promise<void> {
  const worker = navigator.serviceWorker;
  // The worker keeps what goes through it. On the first visit it takes this page over a moment after it has begun.
  if (!worker.controller) {
    await new Promise((done) => {
      worker.addEventListener("controllerchange", done, { once: true });
      setTimeout(done, 10_000);
    });
    if (!worker.controller) throw new Error("This page was loaded past the worker.");
  }
  // One after the other: whatever the page itself needs goes first. The address names the design, as in the worker.
  for (const step of steps) if (!(await caches.match(step))) await (await fetch(`${step}?look=new`, { credentials: "omit", priority: "low" })).arrayBuffer();
}

let work: Promise<void> | undefined;
/** Comes to an end in any case. What broke off goes on from there the next time. */
export function keepSteps(): Promise<void> {
  work ??= fetchSteps().catch(() => {
    work = undefined;
  });
  return work;
}

/** Goes along as soon as the kit keeps the tools on this device. */
export function useSteps(): void {
  const { state } = useOffline();
  useEffect(() => {
    if (state !== "off") void keepSteps();
  }, [state]);
}
