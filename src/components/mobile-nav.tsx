"use client";

import { rtl } from "@/i18n";
import { useLocale } from "@/use-locale";
import { Menu } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { Logo } from "@/components/logo";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { CATEGORY_LABELS, TOOLS, type ToolCategory } from "@/lib/tools";

const CATEGORIES: ToolCategory[] = ["organize", "convert", "edit"];

export function MobileNav() {
  useLocale();
  const [open, setOpen] = useState(false);
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="ghost" size="icon" className="lg:hidden" aria-label="Open menu">
          <Menu aria-hidden />
        </Button>
      </SheetTrigger>
      <SheetContent side={rtl() ? "left" : "right"} className="w-[85vw] max-w-sm overflow-y-auto">
        <SheetHeader>
          <SheetTitle>
            <Logo />
          </SheetTitle>
        </SheetHeader>
        <nav aria-label="Mobile" className="space-y-6 px-4 pb-8">
          {CATEGORIES.map((category) => (
            <div key={category}>
              <p className="mb-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                {CATEGORY_LABELS[category]}
              </p>
              <ul className="space-y-0.5">
                {TOOLS.filter((t) => t.category === category).map((tool) => {
                  const Icon = tool.icon;
                  return (
                    <li key={tool.slug}>
                      <Link
                        href={`/${tool.slug}`}
                        onClick={() => setOpen(false)}
                        className="flex items-center gap-3 rounded-lg px-2 py-2 text-sm hover:bg-muted"
                      >
                        <Icon className="size-4 text-primary" aria-hidden />
                        {tool.name}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
          <div className="space-y-0.5 border-t pt-4">
            {[
              ["/faq", "FAQ"],
              ["/privacy", "Privacy"],
            ].map(([href, label]) => (
              <Link
                key={href}
                href={href}
                onClick={() => setOpen(false)}
                className="block rounded-lg px-2 py-2 text-sm hover:bg-muted"
              >
                {label}
              </Link>
            ))}
          </div>
        </nav>
      </SheetContent>
    </Sheet>
  );
}
