"use client";
// Opens the bench of one tool with the paper that lies on the desk.
import dynamic from "next/dynamic";
import type { ComponentType } from "react";
import { onDesk, useDesk, useRound } from "@/desk/store";
import type { ToolSlug } from "@/tools/list";
import type { BodyProps } from "./parts";

const bodies: Record<ToolSlug, ComponentType<BodyProps>> = {
  "merge-pdf": dynamic(() => import("./tools/merge")),
  "split-pdf": dynamic(() => import("./tools/split")),
  "extract-pages": dynamic(() => import("./tools/extract")),
  "delete-pages": dynamic(() => import("./tools/delete")),
  "organize-pdf": dynamic(() => import("./tools/organize")),
  "rotate-pdf": dynamic(() => import("./tools/rotate")),
  "jpg-to-pdf": dynamic(() => import("./tools/pictures")),
  "pdf-to-image": dynamic(() => import("./tools/images")),
  "add-page-numbers": dynamic(() => import("./tools/numbers")),
  "text-watermark": dynamic(() => import("./tools/words")),
  "image-watermark": dynamic(() => import("./tools/seal")),
  "edit-metadata": dynamic(() => import("./tools/info")),
  "booklet-pdf": dynamic(() => import("./tools/sheets")),
  "crop-pdf": dynamic(() => import("./tools/crop")),
  "pdf-to-text": dynamic(() => import("./tools/text")),
};
/** These have a list of files of their own, whatever lies on the desk. */
const lists: readonly ToolSlug[] = ["merge-pdf", "jpg-to-pdf"];

export function Tool({ slug }: { slug: ToolSlug }) {
  const desk = useDesk();
  const round = useRound();
  const paper = onDesk(desk);
  const Body = bodies[slug];
  // Another paper, or one that was just opened with its password, starts the tool afresh.
  return <Body key={lists.includes(slug) ? round : `${round} ${paper.id} ${paper.pages.length}`} desk={desk} paper={paper} />;
}
