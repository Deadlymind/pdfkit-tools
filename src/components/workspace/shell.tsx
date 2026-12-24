"use client";

import { plural, t } from "@/i18n";
import { useLocale } from "@/use-locale";
import { Message } from "@/components/workspace/message";
import {
  AlertCircle,
  ArrowDown,
  CheckCircle2,
  Download,
  FileArchive,
  FileText,
  Image as ImageIcon,
  Loader2,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
} from "lucide-react";
import type React from "react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import type { TaskState } from "@/hooks/use-task";
import { type UiMessage, createZip, dedupeNames, downloadBlob, errorMessage, formatBytes, pageCountLabel, type OutputFile } from "@/lib/files";
import { cn } from "@/lib/utils";

/* -------------------------------------------------------------------------- */

export function WorkspaceLayout({
  main,
  aside,
  className,
}: {
  main: React.ReactNode;
  aside: React.ReactNode;
  className?: string;
}) {
  const asideRef = useRef<HTMLElement>(null);
  const [asideVisible, setAsideVisible] = useState(true);

  // On small screens the options panel sits below the page grid; offer a
  // floating shortcut to it while it's out of view.
  useEffect(() => {
    const el = asideRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver((entries) => setAsideVisible(entries[entries.length - 1].isIntersecting), {
      rootMargin: "0px 0px -80px 0px",
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div className={cn("grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start", className)}>
      <div className="min-w-0 space-y-4">{main}</div>
      <aside ref={asideRef} className="min-w-0 scroll-mt-20 space-y-4 lg:sticky lg:top-20">
        {aside}
      </aside>
      {!asideVisible && (
        <div className="fixed inset-x-0 bottom-4 z-30 flex justify-center px-4 lg:hidden">
          <Button
            size="lg"
            className="h-11 rounded-full px-5 shadow-xl shadow-primary/30"
            onClick={() => asideRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })}
          >
            <SlidersHorizontal aria-hidden />
            Options & download
            <ArrowDown aria-hidden />
          </Button>
        </div>
      )}
    </div>
  );
}

export function Panel({
  title,
  icon,
  children,
  className,
}: {
  title?: string;
  icon?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("rounded-2xl border bg-card p-4 shadow-sm sm:p-5", className)}>
      {title && (
        <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold tracking-tight">
          {icon ?? <SlidersHorizontal className="size-4 text-primary" aria-hidden />}
          {title}
        </h2>
      )}
      {children}
    </section>
  );
}

export function FileSummary({
  name,
  size,
  pageCount,
  onReset,
  disabled,
  extra,
}: {
  name: string;
  size: number;
  pageCount?: number;
  onReset: () => void;
  disabled?: boolean;
  extra?: React.ReactNode;
}) {
  useLocale();
  return (
    <div className="flex items-center gap-3 rounded-xl border bg-card p-3">
      <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-primary">
        <FileText className="size-5" aria-hidden />
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium" title={name} translate="no" dir="auto">
          {name}
        </p>
        <p className="text-xs text-muted-foreground tabular-nums">
          {formatBytes(size)}
          {pageCount !== undefined && ` · ${pageCountLabel(pageCount)}`}
          {extra}
        </p>
      </div>
      <Button variant="outline" size="sm" onClick={onReset} disabled={disabled}>
        <RefreshCw aria-hidden />
        Change file
      </Button>
    </div>
  );
}

export function LoadingState({ label = "Opening file…" }: { label?: UiMessage }) {
  return (
    <div
      className="flex flex-col items-center justify-center gap-3 rounded-2xl border bg-card px-6 py-20 text-center"
      role="status"
      aria-live="polite"
    >
      <Loader2 className="size-8 animate-spin text-primary" aria-hidden />
      <p className="text-sm text-muted-foreground"><Message value={label} /></p>
    </div>
  );
}

export function ErrorState({
  title = "We couldn't open that file",
  message,
  onRetry,
  retryLabel = "Choose another file",
}: {
  title?: string;
  message: UiMessage;
  onRetry?: () => void;
  retryLabel?: string;
}) {
  return (
    <Alert variant="destructive" className="rounded-xl" role="alert">
      <AlertCircle aria-hidden />
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription>
        <p><Message value={message} /></p>
        {onRetry && (
          <Button variant="outline" size="sm" className="mt-3 text-foreground" onClick={onRetry}>
            {retryLabel}
          </Button>
        )}
      </AlertDescription>
    </Alert>
  );
}

/* -------------------------------------------------------------------------- */

export interface ActionAreaProps {
  task: TaskState;
  actionLabel: React.ReactNode;
  onAction: () => void;
  /** When set, the action button is disabled and this hint explains why. */
  disabledReason?: UiMessage | null;
  onBack: () => void;
  onReset: () => void;
  zipName: string;
}

/** Primary action button, progress indicator, errors and downloadable results. */
export function ActionArea({
  task,
  actionLabel,
  onAction,
  disabledReason,
  onBack,
  onReset,
  zipName,
}: ActionAreaProps) {
  const lang = useLocale();
  if (task.status === "running") {
    const percent = Math.round(task.progress * 100);
    return (
      <div className="space-y-3 rounded-xl border bg-muted/40 p-4" role="status" aria-live="polite">
        <div className="flex items-center justify-between gap-3 text-sm">
          <span className="flex min-w-0 items-center gap-2 font-medium">
            <Loader2 className="size-4 shrink-0 animate-spin text-primary" aria-hidden />
            <span className="min-w-0 [overflow-wrap:anywhere]"><Message value={task.label} /></span>
          </span>
          <bdi translate="no" className="tabular-nums text-muted-foreground">
            {new Intl.NumberFormat(lang, { style: "percent" }).format(task.progress)}
          </bdi>
        </div>
        <Progress value={percent} aria-label="Processing progress" />
        <p className="text-xs text-muted-foreground">Processing on your device. Keep this tab open.</p>
      </div>
    );
  }

  if (task.status === "done") {
    return <ResultPanel outputs={task.outputs} onBack={onBack} onReset={onReset} zipName={zipName} />;
  }

  return (
    <div className="space-y-3">
      {task.status === "error" && (
        <Alert variant="destructive" role="alert">
          <AlertCircle aria-hidden />
          <AlertTitle>Processing failed</AlertTitle>
          <AlertDescription><Message value={task.message} /></AlertDescription>
        </Alert>
      )}
      <Button
        size="lg"
        className="h-11 w-full text-base shadow-md shadow-primary/20"
        onClick={onAction}
        disabled={Boolean(disabledReason)}
      >
        {actionLabel}
      </Button>
      {disabledReason && <p className="text-center text-xs text-muted-foreground"><Message value={disabledReason} /></p>}
    </div>
  );
}

function fileIcon(name: string) {
  return /\.(png|jpe?g)$/i.test(name) ? ImageIcon : FileText;
}

export function ResultPanel({
  outputs,
  onBack,
  onReset,
  zipName,
}: {
  outputs: OutputFile[];
  onBack: () => void;
  onReset: () => void;
  zipName: string;
}) {
  const [zipping, setZipping] = useState<number | null>(null);
  useLocale();
  const files = dedupeNames(outputs);
  const total = files.reduce((sum, f) => sum + f.blob.size, 0);
  const single = files.length === 1;

  const downloadZip = async () => {
    setZipping(0);
    try {
      const zip = await createZip(files, (p) => setZipping(p));
      downloadBlob(zip, zipName);
    } catch (error) {
      toast.error(<Message value={errorMessage(error, "The ZIP archive could not be created.")} />);
    } finally {
      setZipping(null);
    }
  };

  return (
    <div className="space-y-4 rounded-xl border border-success/30 bg-success/5 p-4" aria-live="polite">
      <div className="flex items-start gap-3">
        <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-success" aria-hidden />
        <div>
          <p className="font-semibold" translate="no">{single ? t("Your file is ready") : plural(files.length, "{count} file is ready", "{count} files are ready")}</p>
          <p className="text-xs text-muted-foreground tabular-nums" translate="no">{t("Total size {size}", { size: formatBytes(total) })}</p>
        </div>
      </div>

      {single ? (
        <Button size="lg" className="h-11 w-full text-base" onClick={() => downloadBlob(files[0].blob, files[0].name)}>
          <Download aria-hidden />
          Download
        </Button>
      ) : (
        <>
          <Button size="lg" className="h-11 w-full text-base" onClick={downloadZip} disabled={zipping !== null}>
            {zipping !== null ? <Loader2 className="animate-spin" aria-hidden /> : <FileArchive aria-hidden />}
            {zipping !== null ? t("Creating ZIP… {percent}%", { percent: Math.round(zipping * 100) }) : "Download all as ZIP"}
          </Button>
          <ul className="max-h-64 space-y-1 overflow-y-auto rounded-lg border bg-card p-1">
            {files.map((file) => {
              const Icon = fileIcon(file.name);
              return (
                <li key={file.name} className="flex items-center gap-2 rounded-md px-2 py-1.5 hover:bg-muted">
                  <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                  <span className="min-w-0 flex-1 truncate text-sm" title={file.name} translate="no" dir="auto">
                    {file.name}
                  </span>
                  <span className="text-xs text-muted-foreground tabular-nums">{formatBytes(file.blob.size)}</span>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => downloadBlob(file.blob, file.name)}
                    aria-label={t("Download {name}", { name: file.name })}
                  >
                    <Download aria-hidden />
                  </Button>
                </li>
              );
            })}
          </ul>
        </>
      )}

      {single && (
        <p className="truncate text-center text-xs text-muted-foreground" title={files[0].name} translate="no">
          <bdi>{files[0].name}</bdi> · <bdi>{formatBytes(files[0].blob.size)}</bdi>
        </p>
      )}

      <div className="grid grid-cols-2 gap-2">
        <Button variant="outline" onClick={onBack}>
          <SlidersHorizontal aria-hidden />
          Adjust
        </Button>
        <Button variant="outline" onClick={onReset}>
          <RotateCcw aria-hidden />
          Start over
        </Button>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */

export function OptionGroup({
  label,
  htmlFor,
  hint,
  children,
}: {
  label: string;
  htmlFor?: string;
  hint?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-2">
      <label htmlFor={htmlFor} className="block text-sm font-medium">
        {label}
      </label>
      {children}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

/** A compact segmented control built on native radio inputs. */
export function Segmented<T extends string>({
  value,
  onChange,
  options,
  name,
  columns,
}: {
  value: T;
  onChange: (value: T) => void;
  options: { value: T; label: React.ReactNode; title?: string }[];
  name: string;
  columns?: number;
}) {
  return (
    <div
      role="radiogroup"
      className="grid gap-1 rounded-lg bg-muted p-1"
      style={{ gridTemplateColumns: `repeat(${columns ?? options.length}, minmax(0, 1fr))` }}
    >
      {options.map((option) => {
        const checked = option.value === value;
        return (
          <label
            key={option.value}
            title={option.title}
            className={cn(
              "flex min-w-0 min-h-8 [overflow-wrap:anywhere] cursor-pointer items-center justify-center rounded-md px-2 py-1 text-center text-xs font-medium transition-all has-focus-visible:ring-2 has-focus-visible:ring-ring",
              checked ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
            )}
          >
            <input
              type="radio"
              className="sr-only"
              name={name}
              value={option.value}
              checked={checked}
              onChange={() => onChange(option.value)}
            />
            {option.label}
          </label>
        );
      })}
    </div>
  );
}
