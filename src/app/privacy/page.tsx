import { Check, Cpu, HardDrive, ShieldCheck, X } from "lucide-react";
import type { Metadata } from "next";

import { DesignNote } from "@/design/DesignSwitch";
import { SITE } from "@/lib/site";

export const metadata: Metadata = {
  title: "Privacy",
  description: `${SITE.name} processes PDFs entirely in your browser. Learn what happens to your files and what data we do and don't handle.`,
  alternates: { canonical: "/privacy" },
};

const DOES = [
  "Reads the files you choose using your browser's File API.",
  "Processes them with JavaScript (pdf-lib and PDF.js) running in your tab.",
  "Creates the result in your browser's memory and hands it to you as a download.",
  "Releases temporary memory and download links when you're done or leave the page.",
];

const DOES_NOT = [
  "Upload your documents or images to any server.",
  "Store your files, file names or page contents anywhere.",
  "Require an account, email address or payment.",
  "Use analytics, advertising or tracking cookies in this codebase.",
];

export default function PrivacyPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
      <p className="mb-4 inline-flex items-center gap-2 rounded-full border bg-card px-3 py-1 text-xs font-medium text-muted-foreground">
        <ShieldCheck className="size-3.5 text-success" aria-hidden />
        Privacy
      </p>
      <h1 className="text-4xl font-semibold tracking-tight text-balance">Your files never leave your device</h1>
      <p className="mt-4 text-lg text-muted-foreground">
        {`${SITE.name} runs entirely in your browser. We have no server that can receive your files.`}
      </p>

      <div className="mt-12 grid gap-4 sm:grid-cols-2">
        <div className="rounded-2xl border bg-card p-6">
          <h2 className="flex items-center gap-2 font-semibold">
            <Cpu className="size-5 text-primary" aria-hidden /> What the app does
          </h2>
          <ul className="mt-4 space-y-3 text-sm">
            {DOES.map((item) => (
              <li key={item} className="flex gap-2.5">
                <Check className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />
                <span className="text-muted-foreground">{item}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="rounded-2xl border bg-card p-6">
          <h2 className="flex items-center gap-2 font-semibold">
            <HardDrive className="size-5 text-primary" aria-hidden /> What it never does
          </h2>
          <ul className="mt-4 space-y-3 text-sm">
            {DOES_NOT.map((item) => (
              <li key={item} className="flex gap-2.5">
                <X className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden />
                <span className="text-muted-foreground">{item}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="mt-12 space-y-10 leading-relaxed">
        <section>
          <h2 className="text-2xl font-semibold tracking-tight">How processing works</h2>
          <p className="mt-3 text-muted-foreground">
            When you select or drop a file, your browser gives the page read access to that file only.{" "}
            {`${SITE.name} reads the file into memory. It uses two open-source libraries, pdf-lib to create and edit PDFs and PDF.js to display pages and generate images.`}{" "}
            PDF.js uses a Web Worker, a background thread loaded from this same website, so rendering doesn&apos;t freeze
            the page. The finished file is created as a temporary in-memory link that your browser downloads.
          </p>
        </section>

        <section>
          <h2 className="text-2xl font-semibold tracking-tight">Verify it yourself</h2>
          <p className="mt-3 text-muted-foreground">
            Open your browser&apos;s developer tools and watch the Network tab while you use a tool: you&apos;ll see the
            page&apos;s own code, fonts and PDF.js data files load, but no request contains your document. You can also
            load a tool page, switch off your internet connection, and the tool keeps working.
          </p>
        </section>

        <section>
          <h2 className="text-2xl font-semibold tracking-tight">Hosting and server logs</h2>
          <p className="mt-3 text-muted-foreground">
            {`A web host delivers the static files that make up ${SITE.name}.`}{" "}
            The host may keep standard access logs (such as IP address, requested page and browser type) for security and operations.
            Those logs never include your documents, because your documents are never sent.
          </p>
        </section>

        <section>
          <h2 className="text-2xl font-semibold tracking-tight">Local storage</h2>
          <p className="mt-3 text-muted-foreground">
            Your browser saves your language and theme preferences. Your files are not written to
            local storage, IndexedDB or cookies.
          </p>
          <p className="mt-3 text-muted-foreground">
            The new design does keep the files you open, in this browser only. You can clear them on its privacy page.
          </p>
          <DesignNote className="mt-3 text-muted-foreground" />
        </section>

        <section>
          <h2 className="text-2xl font-semibold tracking-tight">Limits we&apos;re upfront about</h2>
          <ul className="mt-3 list-disc space-y-2 ps-5 text-muted-foreground">
            <li>Password-protected or encrypted PDFs are not supported, and we don&apos;t remove passwords or encryption.</li>
            <li>There is no OCR (text recognition) and no PDF compression.</li>
            <li>
              Watermarks are drawn into the page content. They are not DRM and can be removed by someone with PDF
              editing software.
            </li>
            <li>Very large files are limited by the memory available to your browser.</li>
          </ul>
        </section>
      </div>
    </div>
  );
}
