import Link from "next/link";

import { ToolCard } from "@/components/tool-card";
import { Button } from "@/components/ui/button";
import { TOOLS } from "@/lib/tools";

export const metadata = {
  title: { absolute: "Page not found · PDFKit Tools" },
  robots: { index: false },
};
export default function NotFound() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-24 text-center sm:px-6">
      <p className="text-sm font-semibold text-primary">404</p>
      <h1 className="mt-2 text-4xl font-semibold tracking-tight">
        Page not found
      </h1>
      <p className="mt-4 text-muted-foreground">
        That page doesn&apos;t exist. Maybe one of these tools is what you need?
      </p>
      <Button asChild className="mt-8">
        <Link href="/">Back to all tools</Link>
      </Button>
      <div className="mt-14 grid gap-4 text-left sm:grid-cols-2 lg:grid-cols-4">
        {TOOLS.slice(0, 4).map((tool) => (
          <ToolCard key={tool.slug} tool={tool} />
        ))}
      </div>
    </div>
  );
}
