import { ShieldCheck } from "lucide-react";
import Link from "next/link";

import { Logo } from "@/components/logo";
import { SITE } from "@/lib/site";
import { CATEGORY_LABELS, TOOLS, type ToolCategory } from "@/lib/tools";

const CATEGORIES: ToolCategory[] = ["organize", "convert", "edit"];

export function SiteFooter() {
  return (
    <footer className="mt-24 border-t bg-muted/30">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-14 sm:px-6 lg:grid-cols-[1.3fr_repeat(3,1fr)_0.8fr]">
        <div className="space-y-4">
          <Logo />
          <p className="max-w-xs text-sm text-muted-foreground">{`${SITE.tagline}.`}</p>
          <p className="flex items-center gap-2 text-xs text-muted-foreground">
            <ShieldCheck className="size-4 text-success" aria-hidden />
            Your files never leave your device.
          </p>
        </div>
        {CATEGORIES.map((category) => (
          <div key={category}>
            <p className="mb-3 text-sm font-semibold">{CATEGORY_LABELS[category]}</p>
            <ul className="space-y-2">
              {TOOLS.filter((t) => t.category === category).map((tool) => (
                <li key={tool.slug}>
                  <Link href={`/${tool.slug}`} className="text-sm text-muted-foreground hover:text-foreground">
                    {tool.name}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
        <div>
          <p className="mb-3 text-sm font-semibold">About</p>
          <ul className="space-y-2">
            <li>
              <Link href="/faq" className="text-sm text-muted-foreground hover:text-foreground">
                FAQ
              </Link>
            </li>
            <li>
              <Link href="/privacy" className="text-sm text-muted-foreground hover:text-foreground">
                Privacy
              </Link>
            </li>
            <li>
              <a href="https://deadlymind.com/loadout" className="text-sm text-muted-foreground hover:text-foreground">
                More free tools
              </a>
            </li>
            <li>
              <a href="https://github.com/Deadlymind/pdfkit-tools" className="text-sm text-muted-foreground hover:text-foreground">
                Source on GitHub
              </a>
            </li>
          </ul>
        </div>
      </div>
      <div className="border-t">
        <div className="mx-auto flex max-w-7xl flex-col gap-2 px-4 py-6 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p>{`© ${SITE.name}. Free to use.`}</p>
          <p>Built with pdf-lib and PDF.js. No uploads, no tracking, no accounts.</p>
        </div>
      </div>
    </footer>
  );
}
