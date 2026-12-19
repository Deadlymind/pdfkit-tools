"use client";

import { Loader2 } from "lucide-react";
import dynamic from "next/dynamic";
import type React from "react";
import { useEffect } from "react";

import type { ToolSlug } from "@/lib/tools";

function ToolLoading() {
  return (
    <div className="flex min-h-[320px] items-center justify-center rounded-2xl border border-dashed bg-card" role="status">
      <Loader2 className="size-6 animate-spin text-primary" aria-hidden />
      <span className="sr-only">Loading tool…</span>
    </div>
  );
}

// Each tool is code-split and rendered on the client only: they depend on
// browser APIs (File, canvas, Web Workers) and on browser-only libraries.

const TOOL_COMPONENTS: Record<ToolSlug, React.ComponentType> = {
  "merge-pdf": dynamic(() => import("./merge-tool"), { ssr: false, loading: ToolLoading }),
  "split-pdf": dynamic(() => import("./split-tool"), { ssr: false, loading: ToolLoading }),
  "extract-pages": dynamic(() => import("./extract-tool"), { ssr: false, loading: ToolLoading }),
  "delete-pages": dynamic(() => import("./delete-tool"), { ssr: false, loading: ToolLoading }),
  "organize-pdf": dynamic(() => import("./organize-tool"), { ssr: false, loading: ToolLoading }),
  "rotate-pdf": dynamic(() => import("./rotate-tool"), { ssr: false, loading: ToolLoading }),
  "jpg-to-pdf": dynamic(() => import("./images-to-pdf-tool"), { ssr: false, loading: ToolLoading }),
  "pdf-to-image": dynamic(() => import("./pdf-to-image-tool"), { ssr: false, loading: ToolLoading }),
  "add-page-numbers": dynamic(() => import("./page-numbers-tool"), { ssr: false, loading: ToolLoading }),
  "text-watermark": dynamic(() => import("./text-watermark-tool"), { ssr: false, loading: ToolLoading }),
  "image-watermark": dynamic(() => import("./image-watermark-tool"), { ssr: false, loading: ToolLoading }),
  "edit-metadata": dynamic(() => import("./metadata-tool"), { ssr: false, loading: ToolLoading }),
};

export function ToolApp({ slug }: { slug: ToolSlug }) {
  const Component = TOOL_COMPONENTS[slug];
  // A file dropped beside the drop area made the browser open it in this tab, and the loaded files, the
  // options and any result were gone. Drops outside a drop area are now ignored.
  useEffect(() => {
    const block = (event: DragEvent) => {
      if (event.dataTransfer?.types.includes("Files")) event.preventDefault();
    };
    window.addEventListener("dragover", block);
    window.addEventListener("drop", block);
    return () => {
      window.removeEventListener("dragover", block);
      window.removeEventListener("drop", block);
    };
  }, []);
  return <Component />;
}
