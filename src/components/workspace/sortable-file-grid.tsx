"use client";

import { sortAccessibility } from "@/components/workspace/sort-accessibility";
import { t } from "@/i18n";
import { useLocale } from "@/use-locale";
import {
  closestCenter,
  DndContext,
  type DragEndEvent,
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
import { ChevronLeft, ChevronRight, GripVertical, X } from "lucide-react";
import type React from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export interface SortableFileItem {
  id: string;
}

/** A drag-and-drop grid of file cards (used by Merge and Images to PDF). */
export function SortableFileGrid<T extends SortableFileItem>({
  items,
  onChange,
  renderPreview,
  renderMeta,
  title,
  disabled,
}: {
  items: T[];
  onChange: (items: T[]) => void;
  renderPreview: (item: T) => React.ReactNode;
  renderMeta: (item: T) => { name: string; detail: React.ReactNode };
  title: (item: T) => string;
  disabled?: boolean;
}) {
  useLocale();
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    const from = items.findIndex((i) => i.id === active.id);
    const to = items.findIndex((i) => i.id === over.id);
    if (from >= 0 && to >= 0) onChange(arrayMove(items, from, to));
  };

  const move = (index: number, delta: number) => {
    const to = index + delta;
    if (to < 0 || to >= items.length) return;
    onChange(arrayMove(items, index, to));
  };

  return (
    <DndContext accessibility={sortAccessibility(items, "file")} sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
      <SortableContext items={items.map((i) => i.id)} strategy={rectSortingStrategy} disabled={disabled}>
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(140px,1fr))] gap-3 sm:grid-cols-[repeat(auto-fill,minmax(160px,1fr))] sm:gap-4">
          {items.map((item, index) => (
            <SortableCard
              key={item.id}
              id={item.id}
              index={index}
              total={items.length}
              label={title(item)}
              preview={renderPreview(item)}
              meta={renderMeta(item)}
              onRemove={() => onChange(items.filter((i) => i.id !== item.id))}
              onMove={(delta) => move(index, delta)}
              disabled={disabled}
            />
          ))}
        </ul>
      </SortableContext>
    </DndContext>
  );
}

function SortableCard({
  id,
  index,
  total,
  label,
  preview,
  meta,
  onRemove,
  onMove,
  disabled,
}: {
  id: string;
  index: number;
  total: number;
  label: string;
  preview: React.ReactNode;
  meta: { name: string; detail: React.ReactNode };
  onRemove: () => void;
  onMove: (delta: number) => void;
  disabled?: boolean;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id, disabled });
  const stop = {
    onPointerDown: (e: React.PointerEvent) => e.stopPropagation(),
    onKeyDown: (e: React.KeyboardEvent) => e.stopPropagation(),
  };

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn(
        "group relative flex touch-manipulation flex-col rounded-xl border bg-card p-1.5 transition-shadow hover:shadow-md",
        isDragging && "z-10 opacity-70 shadow-xl ring-2 ring-primary/40",
      )}
      {...attributes}
      {...listeners}
      aria-roledescription={t("Sortable item")}
      aria-label={t("{name}, position {position} of {total}. Press Space to move.", { name: label, position: index + 1, total })}
    >
      <div className="relative overflow-hidden rounded-lg bg-muted/60">
        {preview}
        <span className="absolute top-2 left-2 flex h-6 min-w-6 items-center justify-center rounded-md bg-foreground/85 px-1.5 text-xs font-semibold text-background tabular-nums">
          {index + 1}
        </span>
        <span
          className="pointer-events-none absolute top-2 right-2 flex size-6 items-center justify-center rounded-md bg-background/90 text-muted-foreground shadow-sm"
          aria-hidden
        >
          <GripVertical className="size-4" />
        </span>
        <div className="absolute inset-x-0 bottom-0 flex justify-center gap-1 p-1.5 sm:opacity-0 sm:transition-opacity sm:group-focus-within:opacity-100 sm:group-hover:opacity-100">
          <Button
            variant="secondary"
            size="icon-sm"
            className="shadow-sm"
            onClick={() => onMove(-1)}
            disabled={disabled || index === 0}
            aria-label={t("Move {name} earlier", { name: label })}
            {...stop}
          >
            <ChevronLeft className="rtl:rotate-180" aria-hidden />
          </Button>
          <Button
            variant="secondary"
            size="icon-sm"
            className="shadow-sm"
            onClick={onRemove}
            disabled={disabled}
            aria-label={t("Remove {name}", { name: label })}
            {...stop}
          >
            <X aria-hidden />
          </Button>
          <Button
            variant="secondary"
            size="icon-sm"
            className="shadow-sm"
            onClick={() => onMove(1)}
            disabled={disabled || index === total - 1}
            aria-label={t("Move {name} later", { name: label })}
            {...stop}
          >
            <ChevronRight className="rtl:rotate-180" aria-hidden />
          </Button>
        </div>
      </div>
      <div className="min-w-0 px-1 pt-2 pb-1">
        <p className="truncate text-xs font-medium" title={meta.name} translate="no" dir="auto">
          {meta.name}
        </p>
        <p className="text-[11px] text-muted-foreground tabular-nums" translate="no">{meta.detail}</p>
      </div>
    </li>
  );
}
