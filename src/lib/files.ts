import { locale, plural, t } from "@/i18n";

type Values = Record<string, string | number>;
// Keep the key and values separate until render, including for errors that stay
// on screen during a language change. File names never become dictionary keys.
export type UiMessage = string | { key: string; values: Values } | { render: () => string };

export function message(key: string, values: Values): UiMessage {
  return { key, values };
}

export function resolveMessage(value: UiMessage): string {
  if (typeof value === "string") return t(value);
  return "render" in value ? value.render() : t(value.key, value.values);
}

export function pageCountLabel(count: number): string {
  return plural(count, "{count} page", "{count} pages");
}

/** Error whose message is safe and helpful to show directly to the user. */
export class UserFacingError extends Error {
  constructor(readonly detail: UiMessage) {
    super(resolveMessage(detail));
    this.name = "UserFacingError";
  }
}

export interface OutputFile {
  name: string;
  blob: Blob;
}

export type ImageKind = "jpeg" | "png";

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return "—";
  if (locale() !== "en") {
    const units = ["byte", "kilobyte", "megabyte", "gigabyte"];
    let i = 0;
    while (bytes >= 1024 && i < units.length - 1) {
      bytes /= 1024;
      i++;
    }
    return new Intl.NumberFormat(locale(), {
      style: "unit", unit: units[i], maximumFractionDigits: bytes >= 100 ? 0 : 1,
    }).format(bytes);
  }
  if (bytes < 1024) return `${bytes} B`;
  const units = ["KB", "MB", "GB"];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit++;
  }
  return `${value.toFixed(value >= 100 ? 0 : 1)} ${units[unit]}`;
}

export async function readFileBytes(file: Blob): Promise<Uint8Array> {
  try {
    return new Uint8Array(await file.arrayBuffer());
  } catch {
    throw new UserFacingError(
      "The file could not be read. It may have been moved, deleted or is not accessible.",
    );
  }
}

/** PDF files start with "%PDF-", but some tools prepend junk bytes; the spec allows up to 1024. */
export function isPdfBytes(bytes: Uint8Array): boolean {
  const limit = Math.min(bytes.length - 5, 1024);
  for (let i = 0; i <= limit; i++) {
    if (
      bytes[i] === 0x25 && // %
      bytes[i + 1] === 0x50 && // P
      bytes[i + 2] === 0x44 && // D
      bytes[i + 3] === 0x46 && // F
      bytes[i + 4] === 0x2d // -
    ) {
      return true;
    }
  }
  return false;
}

export function detectImageKind(bytes: Uint8Array): ImageKind | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "jpeg";
  }
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return "png";
  }
  return null;
}

export function looksLikePdfFile(file: File): boolean {
  return file.type === "application/pdf" || /\.pdf$/i.test(file.name);
}

export function looksLikeImageFile(file: File): boolean {
  return /^image\/(jpeg|png)$/.test(file.type) || /\.(jpe?g|png)$/i.test(file.name);
}

export function baseName(fileName: string): string {
  // Only a real file extension is cut off: "Report v1.2" keeps its ".2".
  const name = fileName.replace(/\.(pdf|jpe?g|png)$/i, "");
  const cleaned = name.replace(/[\\/:*?"<>|]+/g, "_").trim();
  return cleaned || t("document");
}

export function pdfBlob(bytes: Uint8Array): Blob {
  // Copy into a fresh ArrayBuffer-backed view so the Blob type is always valid.
  return new Blob([bytes.slice().buffer as ArrayBuffer], { type: "application/pdf" });
}

/** Triggers a browser download and revokes the temporary object URL afterwards. */
export function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  a.rel = "noopener";
  a.style.display = "none";
  document.body.appendChild(a);
  a.click();
  a.remove();
  // Give the browser time to start the download before releasing the memory.
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

/** Ensures every file name in a list is unique by appending (2), (3)... */
export function dedupeNames(files: OutputFile[]): OutputFile[] {
  const seen = new Map<string, number>();
  return files.map((file) => {
    const count = seen.get(file.name) ?? 0;
    seen.set(file.name, count + 1);
    if (count === 0) return file;
    const dot = file.name.lastIndexOf(".");
    const name =
      dot > 0
        ? `${file.name.slice(0, dot)} (${count + 1})${file.name.slice(dot)}`
        : `${file.name} (${count + 1})`;
    return { ...file, name };
  });
}

export async function createZip(
  files: OutputFile[],
  onProgress?: (fraction: number) => void,
): Promise<Blob> {
  const { default: JSZip } = await import("jszip");
  const zip = new JSZip();
  for (const file of dedupeNames(files)) {
    zip.file(file.name, file.blob);
  }
  // Already-compressed formats (PDF streams, PNG, JPEG) gain little from DEFLATE.
  return zip.generateAsync({ type: "blob", compression: "STORE" }, (meta) =>
    onProgress?.(meta.percent / 100),
  );
}

/**
 * Lets the browser handle input and paint (progress bars etc.) between heavy
 * steps. A MessageChannel task is used instead of setTimeout because browsers
 * throttle timers to ≥1s in background tabs, which would stall long jobs when
 * the user switches tabs.
 */
export function yieldToBrowser(): Promise<void> {
  if (typeof MessageChannel === "undefined") {
    return new Promise((resolve) => setTimeout(resolve, 0));
  }
  return new Promise((resolve) => {
    const channel = new MessageChannel();
    channel.port1.onmessage = () => {
      channel.port1.close();
      resolve();
    };
    channel.port2.postMessage(null);
  });
}

export function errorMessage(error: unknown, fallback: UiMessage = "Something went wrong."): UiMessage {
  if (error instanceof UserFacingError) return error.detail;
  if (error instanceof Error && error.name === "AbortError") return "The operation was cancelled.";
  if (error instanceof RangeError && /allocation|memory|Array buffer/i.test(error.message)) {
    return "Your browser ran out of memory while processing this file. Try a smaller file or fewer pages.";
  }
  return fallback;
}
