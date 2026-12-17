import { ArrowUpRight } from "lucide-react";
import Link from "next/link";

import type { ToolDefinition } from "@/lib/tools";
import { cn } from "@/lib/utils";

export function ToolCard({ tool, className }: { tool: ToolDefinition; className?: string }) {
  const Icon = tool.icon;
  return (
    <Link
      href={`/${tool.slug}`}
      className={cn(
        "group relative flex h-full flex-col gap-4 rounded-2xl border bg-card p-5 transition-all duration-200",
        "hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-[0_12px_32px_-12px_color-mix(in_oklch,var(--primary)_35%,transparent)]",
        "focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
        className,
      )}
    >
      <div className="flex items-start justify-between">
        <span className="flex size-11 items-center justify-center rounded-xl bg-brand-soft text-primary transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
          <Icon className="size-5" aria-hidden />
        </span>
        <ArrowUpRight
          className="size-4 text-muted-foreground opacity-0 transition-all group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:opacity-100"
          aria-hidden
        />
      </div>
      <div className="space-y-1.5">
        <h3 className="font-semibold tracking-tight">{tool.name}</h3>
        <p className="text-sm leading-relaxed text-muted-foreground">{tool.tagline}</p>
      </div>
    </Link>
  );
}
