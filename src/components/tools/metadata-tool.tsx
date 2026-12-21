"use client";

import { Eraser, Info, Loader2 } from "lucide-react";
import { useEffect, useId, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { PagePreview } from "@/components/workspace/page-preview";
import { ActionArea, ErrorState, FileSummary, Panel, WorkspaceLayout } from "@/components/workspace/shell";
import { type LoadedPdf, SinglePdfTool } from "@/components/workspace/single-pdf-tool";
import { useTask } from "@/hooks/use-task";
import { type UiMessage, errorMessage, pdfBlob } from "@/lib/files";
import { type PdfMetadata, readMetadata, writeMetadata } from "@/lib/pdf/operations";

type TextField = "title" | "author" | "subject" | "keywords" | "creator" | "producer";

const TEXT_FIELDS: { key: TextField; label: string; placeholder: string; multiline?: boolean }[] = [
  { key: "title", label: "Title", placeholder: "Document title" },
  { key: "author", label: "Author", placeholder: "Author name" },
  { key: "subject", label: "Subject", placeholder: "What the document is about", multiline: true },
  { key: "keywords", label: "Keywords", placeholder: "Comma-separated, e.g. report, 2026, finance" },
  { key: "creator", label: "Creator", placeholder: "Application that created the original" },
  { key: "producer", label: "Producer", placeholder: "Application that produced the PDF" },
];

/** Converts a Date to the value format of <input type="datetime-local">. */
function toLocalInput(date: Date | null): string {
  if (!date || Number.isNaN(date.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function fromLocalInput(value: string): Date | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

interface FormState {
  title: string;
  author: string;
  subject: string;
  keywords: string;
  creator: string;
  producer: string;
  created: string;
  modified: string;
}

const EMPTY: FormState = { title: "", author: "", subject: "", keywords: "", creator: "", producer: "", created: "", modified: "" };

export default function MetadataTool() {
  return <SinglePdfTool>{(pdf) => <MetadataWorkspace {...pdf} />}</SinglePdfTool>;
}

function MetadataWorkspace({ file, bytes, doc, pageCount, base, reset }: LoadedPdf) {
  const [form, setForm] = useState<FormState | null>(null);
  const [original, setOriginal] = useState<FormState | null>(null);
  const [loadError, setLoadError] = useState<UiMessage | null>(null);
  const [hasXmp, setHasXmp] = useState(false);
  const task = useTask();
  const idPrefix = useId();

  useEffect(() => {
    let cancelled = false;
    readMetadata(bytes)
      .then((meta) => {
        if (cancelled) return;
        const state: FormState = {
          title: meta.title,
          author: meta.author,
          subject: meta.subject,
          keywords: meta.keywords,
          creator: meta.creator,
          producer: meta.producer,
          created: toLocalInput(meta.creationDate),
          modified: toLocalInput(meta.modificationDate),
        };
        setForm(state);
        setOriginal(state);
        setHasXmp(meta.hasXmp);
      })
      .catch((error) => {
        if (!cancelled) setLoadError(errorMessage(error, "The document properties could not be read."));
      });
    return () => {
      cancelled = true;
    };
  }, [bytes]);

  if (loadError) return <ErrorState message={loadError} onRetry={reset} />;

  const update = (patch: Partial<FormState>) => {
    task.reset();
    setForm((prev) => (prev ? { ...prev, ...patch } : prev));
  };

  const changed = form && original && JSON.stringify(form) !== JSON.stringify(original);

  const run = () =>
    task.run(async (progress) => {
      if (!form) throw new Error("Form not ready");
      const meta: PdfMetadata = {
        title: form.title,
        author: form.author,
        subject: form.subject,
        keywords: form.keywords,
        creator: form.creator,
        producer: form.producer,
        creationDate: fromLocalInput(form.created),
        modificationDate: fromLocalInput(form.modified),
      };
      const out = await writeMetadata(bytes, meta, progress);
      return [{ name: `${base}.pdf`, blob: pdfBlob(out) }];
    });

  return (
    <WorkspaceLayout
      main={
        <>
          <FileSummary name={file.name} size={file.size} pageCount={pageCount} onReset={reset} disabled={task.busy} />
          <Panel title="Document properties" icon={<Info className="size-4 text-primary" aria-hidden />}>
            {!form ? (
              <div className="flex items-center gap-2 py-10 text-sm text-muted-foreground" role="status">
                <Loader2 className="size-4 animate-spin text-primary" aria-hidden /> Reading properties…
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {TEXT_FIELDS.map((field) => {
                  const id = `${idPrefix}-${field.key}`;
                  return (
                    <div key={field.key} className={field.multiline ? "space-y-2 sm:col-span-2" : "space-y-2"}>
                      <label htmlFor={id} className="text-sm font-medium">
                        {field.label}
                      </label>
                      {field.multiline ? (
                        <Textarea
                          id={id}
                          dir="auto"
                          value={form[field.key]}
                          placeholder={field.placeholder}
                          onChange={(e) => update({ [field.key]: e.target.value })}
                          rows={2}
                        />
                      ) : (
                        <Input
                          id={id}
                          dir="auto"
                          value={form[field.key]}
                          placeholder={field.placeholder}
                          onChange={(e) => update({ [field.key]: e.target.value })}
                        />
                      )}
                    </div>
                  );
                })}
                <div className="space-y-2">
                  <label htmlFor={`${idPrefix}-created`} className="text-sm font-medium">
                    Created
                  </label>
                  <Input
                    id={`${idPrefix}-created`}
                    type="datetime-local"
                    value={form.created}
                    onChange={(e) => update({ created: e.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <label htmlFor={`${idPrefix}-modified`} className="text-sm font-medium">
                    Modified
                  </label>
                  <div className="flex gap-2">
                    <Input
                      id={`${idPrefix}-modified`}
                      type="datetime-local"
                      value={form.modified}
                      onChange={(e) => update({ modified: e.target.value })}
                    />
                    <Button variant="outline" size="sm" className="h-8" onClick={() => update({ modified: toLocalInput(new Date()) })}>
                      Now
                    </Button>
                  </div>
                </div>
              </div>
            )}
          </Panel>
        </>
      }
      aside={
        <>
          <Panel>
            <PagePreview doc={doc} pageIndex={0} maxWidth={240} maxHeight={240} />
          </Panel>
          <Panel title="Save changes">
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-2">
                <Button variant="outline" onClick={() => update(EMPTY)} disabled={!form}>
                  <Eraser aria-hidden />
                  Clear all
                </Button>
                <Button variant="outline" onClick={() => original && update(original)} disabled={!changed}>
                  Revert
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">
                Empty fields are removed from the file.
                {hasXmp && " This PDF also has an XMP metadata stream; it will be removed so readers show your values."}
              </p>
              <ActionArea
                task={task.state}
                actionLabel="Save metadata"
                onAction={run}
                disabledReason={!form ? "Reading properties…" : null}
                onBack={task.reset}
                onReset={reset}
                zipName={`${base}.zip`}
              />
            </div>
          </Panel>
        </>
      }
    />
  );
}
