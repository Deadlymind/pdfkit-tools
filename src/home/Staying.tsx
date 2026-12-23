"use client";
// The promise that files stay here, with what can really be said about it at this moment.
import { Download } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { untouched } from "@/desk/desk";
import { useDesk } from "@/desk/store";
import { useOffline } from "@/kit";
import { keepSteps } from "@/site/steps";

const never = () => () => undefined;
const wait = (ms: number) => new Promise<undefined>((done) => setTimeout(() => done(undefined), ms));

/** Whoever pays for every megabyte decides alone. */
const isSparing = () => (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData === true;

/** Asks the service worker of the kit for the whole site. It tells `useOffline` when everything is there. False when this browser has none. */
async function fetchTools(): Promise<boolean> {
  const worker = (await Promise.race([navigator.serviceWorker.ready, wait(12_000)]))?.active;
  if (!worker) return false;
  await keepSteps();
  worker.postMessage({ loadout: "keep" });
  return true;
}

export function Staying() {
  const { state } = useOffline();
  const able = useSyncExternalStore(never, () => "serviceWorker" in navigator, () => true);
  const [asked, setAsked] = useState(false);
  const [refused, setRefused] = useState(false);
  const working = useDesk() !== untouched;
  const ask = useCallback(async () => {
    setAsked(true);
    // What broke off half way goes on from there when somebody asks again.
    if (await fetchTools()) await wait(60_000);
    else setRefused(true);
    setAsked(false);
  }, []);
  // Whoever only reads this page does not get all the tools. A file of one's own on the desk is work, as on the page of a tool.
  useEffect(() => {
    if (!working || !able || isSparing()) return;
    const timer = setTimeout(() => void ask(), 2_000);
    return () => clearTimeout(timer);
  }, [working, able, ask]);

  const saving = asked || state === "saving";
  return (
    <section className="staying" aria-labelledby="staying-title">
      <h2 id="staying-title">Pull the plug and try it</h2>
      <div>
        <p>There is no server that could take your files. The page itself does the work, on your device. Once the tools are saved here, they open without a connection, too.</p>
        <p className="staying-state" role="status">
          {state === "ready" ? "The tools are saved on this device. You can go offline now." : saving ? "The tools are being saved on this device…" : !able || refused ? "This browser does not save the tools for later. They need a connection to open." : null}
        </p>
        {state === "ready" || saving || !able || refused ? null : (
          <button type="button" className="btn" onClick={() => void ask()}>
            <Download size={18} aria-hidden="true" />
            Save the tools on this device
          </button>
        )}
        <p>
          <Link href="/privacy/" prefetch={false}>
            What is kept in this browser
          </Link>
        </p>
      </div>
    </section>
  );
}
