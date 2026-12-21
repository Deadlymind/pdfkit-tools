"use client";

import { FileUp, ImagePlus, Lock } from "lucide-react";
import { useCallback, useId, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export interface DropzoneProps {
  accept: "pdf" | "image";
  multiple?: boolean;
  onFiles: (files: File[]) => void;
  disabled?: boolean;
  /** Compact variant used for "add more files" inside a workspace. */
  compact?: boolean;
  title?: string;
  description?: string;
  className?: string;
}

const ACCEPT = {
  pdf: "application/pdf,.pdf",
  image: "image/jpeg,image/png,.jpg,.jpeg,.png",
};

export function Dropzone({
  accept,
  multiple = false,
  onFiles,
  disabled,
  compact,
  title,
  description,
  className,
}: DropzoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const dragDepth = useRef(0);
  const inputId = useId();

  const handleFiles = useCallback(
    (list: FileList | null) => {
      if (!list || list.length === 0) return;
      const files = Array.from(list);
      onFiles(multiple ? files : files.slice(0, 1));
    },
    [multiple, onFiles],
  );

  const Icon = accept === "pdf" ? FileUp : ImagePlus;
  const noun = accept === "pdf" ? (multiple ? "PDF files" : "a PDF file") : multiple ? "images" : "an image";
  const heading = title ?? `Drop ${noun} here`;
  const hint = description ?? (accept === "pdf" ? "PDF documents" : "JPG and PNG images");

  return (
    <div
      className={cn(
        "group relative flex flex-col items-center justify-center rounded-2xl border-2 border-dashed text-center transition-colors",
        compact ? "gap-2 px-4 py-5" : "gap-4 px-6 py-14 sm:py-20",
        dragging
          ? "border-primary bg-brand-soft/70"
          : "border-border bg-card hover:border-primary/50 hover:bg-brand-soft/30",
        disabled && "pointer-events-none opacity-60",
        className,
      )}
      onDragEnter={(e) => {
        e.preventDefault();
        dragDepth.current++;
        setDragging(true);
      }}
      onDragOver={(e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = "copy";
      }}
      onDragLeave={(e) => {
        e.preventDefault();
        dragDepth.current = Math.max(0, dragDepth.current - 1);
        if (dragDepth.current === 0) setDragging(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        dragDepth.current = 0;
        setDragging(false);
        if (!disabled) handleFiles(e.dataTransfer.files);
      }}
    >
      <div
        className={cn(
          "flex items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-lg shadow-primary/20 transition-transform group-hover:scale-105",
          compact ? "size-9 rounded-xl" : "size-16",
        )}
      >
        <Icon className={compact ? "size-4" : "size-7"} aria-hidden />
      </div>
      <div className="space-y-1">
        <p className={cn("font-semibold tracking-tight", compact ? "text-sm" : "text-lg sm:text-xl")}>
          {heading}
        </p>
        <p className="text-sm text-muted-foreground">
          or{" "}
          <label htmlFor={inputId} className="cursor-pointer font-medium text-primary underline-offset-4 hover:underline">
            browse your device
          </label>{" "}
          · {hint}
        </p>
      </div>
      {!compact && (
        <>
          <Button size="lg" className="h-11 px-6 text-base" onClick={() => inputRef.current?.click()}>
            {accept === "pdf" ? (multiple ? "Select PDF files" : "Select PDF file") : multiple ? "Select images" : "Select image"}
          </Button>
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Lock className="size-3.5" aria-hidden />
            Files stay on your device — nothing is uploaded.
          </p>
        </>
      )}
      <input
        ref={inputRef}
        id={inputId}
        type="file"
        className="sr-only"
        accept={ACCEPT[accept]}
        multiple={multiple}
        disabled={disabled}
        onChange={(e) => {
          handleFiles(e.target.files);
          // Allow selecting the same file again after a reset.
          e.target.value = "";
        }}
      />
    </div>
  );
}
