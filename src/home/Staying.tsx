"use client";
// The promise that files stay here, with what can really be said about it at this moment.
import Link from "next/link";
import { useOffline } from "@/kit";

export function Staying() {
  const { state } = useOffline();
  return (
    <section className="staying" aria-labelledby="staying-title">
      <h2 id="staying-title">Pull the plug and try it</h2>
      <div>
        <p>There is no server that could take your files. The page itself does the work, on your device, and it goes on without a connection.</p>
        <p className="staying-state" data-state={state} role="status">
          {state === "ready" ? "The tools are saved on this device. You can go offline now." : state === "saving" ? "The tools are being saved on this device…" : "This browser does not save the tools for later. While the page is open, they work without a connection, too."}
        </p>
        <p>
          <Link href="/privacy/" prefetch={false}>
            What is kept in this browser
          </Link>
        </p>
      </div>
    </section>
  );
}
