"use client";

import { sortAccessibility } from "@/components/workspace/sort-accessibility";
import { t } from "@/i18n";
import { useLocale } from "@/use-locale";
import {
  closestCenter,
  DndContext,
  type DragEndEvent,
  DragOverlay,
  type DragStartEvent,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  arrayMove,
  rectSortingStrategy,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Check, GripVertical, X } from "lucide-react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import type React from "react";
import { useState } from "react";

import { PageThumbnail } from "@/components/workspace/page-thumbnail";
import { cn } from "@/lib/utils";

export interface PageItem {
  /** Stable id used for React keys and drag-and-drop. */
  id: string;
  /** Zero-based index of the page in the source document. */
  pageIndex: number;
  /** Extra clockwise rotation for preview. */
  rotation?: number;
}

export function createPageItems(pageCount: number): PageItem[] {
  return Array.from({ length: pageCount }, (_, i) => ({ id: `p${i}`, pageIndex: i }));
}

export interface PageGridProps {
  doc: PDFDocumentProxy;
  items: PageItem[];
  selected?: ReadonlySet<number>;
  /** "select" highlights chosen pages; "delete" marks them for removal. */
  tone?: "select" | "delete";
  onPageClick?: (pageIndex: number, event: React.MouseEvent | React.KeyboardEvent) => void;
  sortable?: boolean;
  onReorder?: (items: PageItem[]) => void;
  renderActions?: (item: PageItem, position: number) => React.ReactNode;
  /** Optional label under the thumbnail; defaults to "Page N". */
  caption?: (item: PageItem, position: number) => React.ReactNode;
  className?: string;
}

export function PageGrid(props: PageGridProps) {
  const { items, sortable, onReorder, doc, className } = props;
  const [activeId, setActiveId] = useState<string | null>(null);
  useLocale();
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const grid = (
    <ul
      className={cn(
        "grid grid-cols-[repeat(auto-fill,minmax(128px,1fr))] gap-3 sm:grid-cols-[repeat(auto-fill,minmax(150px,1fr))] sm:gap-4",
        className,
      )}
      aria-label="Pages"
    >
      {items.map((item, position) =>
        sortable ? (
          <SortableTile key={item.id} item={item} position={position} {...props} />
        ) : (
          <li key={item.id}>
            <Tile item={item} position={position} {...props} />
          </li>
        ),
      )}
    </ul>
  );

  if (!sortable) return grid;

  const onDragStart = (event: DragStartEvent) => setActiveId(String(event.active.id));
  const onDragEnd = (event: DragEndEvent) => {
    setActiveId(null);
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const from = items.findIndex((i) => i.id === active.id);
    const to = items.findIndex((i) => i.id === over.id);
    if (from < 0 || to < 0) return;
    onReorder?.(arrayMove(items, from, to));
  };
  const activeItem = activeId ? items.find((i) => i.id === activeId) : undefined;

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onDragCancel={() => setActiveId(null)}
      accessibility={sortAccessibility(items, "page")}
    >
      <SortableContext items={items.map((i) => i.id)} strategy={rectSortingStrategy}>
        {grid}
      </SortableContext>
      <DragOverlay dropAnimation={{ duration: 180, easing: "cubic-bezier(0.2, 0, 0, 1)" }}>
        {activeItem ? (
          <div className="rotate-2 scale-105 rounded-xl border bg-card shadow-2xl">
            <PageThumbnail doc={doc} pageIndex={activeItem.pageIndex} rotation={activeItem.rotation} />
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}

interface TileProps extends PageGridProps {
  item: PageItem;
  position: number;
  dragHandle?: React.ReactNode;
  dragging?: boolean;
}

function Tile({
  doc,
  item,
  position,
  selected,
  tone = "select",
  onPageClick,
  renderActions,
  caption,
  dragHandle,
  dragging,
}: TileProps) {
  const isSelected = selected?.has(item.pageIndex) ?? false;
  const interactive = Boolean(onPageClick);
  const markedForDelete = tone === "delete" && isSelected;

  return (
    <div
      className={cn(
        "group relative flex flex-col rounded-xl border bg-card p-1.5 transition-all",
        interactive && "cursor-pointer hover:border-primary/50 hover:shadow-md",
        isSelected && tone === "select" && "border-primary ring-2 ring-primary/40",
        markedForDelete && "border-destructive ring-2 ring-destructive/40",
        dragging && "opacity-40",
      )}
      onClick={interactive ? (e) => onPageClick?.(item.pageIndex, e) : undefined}
      onKeyDown={
        interactive
          ? (e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onPageClick?.(item.pageIndex, e);
              }
            }
          : undefined
      }
      role={interactive ? "checkbox" : undefined}
      aria-checked={interactive ? isSelected : undefined}
      aria-label={interactive ? t("Page {page}", { page: item.pageIndex + 1 }) : undefined}
      tabIndex={interactive ? 0 : undefined}
    >
      <div className="relative overflow-hidden rounded-lg bg-muted/60">
        <PageThumbnail
          doc={doc}
          pageIndex={item.pageIndex}
          rotation={item.rotation}
          className={cn(markedForDelete && "opacity-40 grayscale")}
        />
        {markedForDelete && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <span className="flex size-10 items-center justify-center rounded-full bg-destructive text-white shadow-lg">
              <X className="size-5" aria-hidden />
            </span>
          </div>
        )}
        {interactive && tone === "select" && (
          <span
            className={cn(
              "pointer-events-none absolute top-2 left-2 flex size-5 items-center justify-center rounded-md border-2 transition-colors",
              isSelected
                ? "border-primary bg-primary text-primary-foreground"
                : "border-muted-foreground/40 bg-background/90 opacity-0 group-hover:opacity-100",
            )}
            aria-hidden
          >
            {isSelected && <Check className="size-3.5" strokeWidth={3} />}
          </span>
        )}
        {dragHandle}
        {renderActions && (
          <div
            className="absolute inset-x-0 bottom-0 flex justify-center gap-1 p-1.5 opacity-100 transition-opacity sm:opacity-0 sm:group-focus-within:opacity-100 sm:group-hover:opacity-100"
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => e.stopPropagation()}
            onPointerDown={(e) => e.stopPropagation()}
          >
            {renderActions(item, position)}
          </div>
        )}
      </div>
      <div className="flex items-center justify-center gap-1 px-1 pt-1.5 pb-0.5 text-xs font-medium text-muted-foreground tabular-nums">
        {caption ? caption(item, position) : <span translate="no">{t("Page {page}", { page: item.pageIndex + 1 })}</span>}
      </div>
    </div>
  );
}

function SortableTile(props: TileProps) {
  const { item, position } = props;
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: item.id,
  });

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className="touch-manipulation"
      {...attributes}
      {...listeners}
      aria-roledescription={t("Sortable item")}
      aria-label={t("Page {page}, position {position} of {total}", { page: item.pageIndex + 1, position: position + 1, total: props.items.length })}
    >
      <Tile
        {...props}
        dragging={isDragging}
        dragHandle={
          <span
            className="pointer-events-none absolute top-2 right-2 flex size-6 items-center justify-center rounded-md bg-background/90 text-muted-foreground shadow-sm"
            aria-hidden
          >
            <GripVertical className="size-4" />
          </span>
        }
      />
    </li>
  );
}
