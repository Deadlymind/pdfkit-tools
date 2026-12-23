// What the page has to know before the engine does anything. The engine itself, with the library that writes PDFs, is
// large and only loaded by the worker, so nothing in here may lead to it.
import type { Job } from "./jobs";

/** PDF files start with "%PDF-". Some programs put other bytes in front; readers accept up to 1024 of them. */
export function looksLikePdf(bytes: Uint8Array): boolean {
  const mark = [0x25, 0x50, 0x44, 0x46, 0x2d];
  for (let at = 0; at <= Math.min(bytes.length - 5, 1024); at += 1) if (mark.every((byte, index) => bytes[at + index] === byte)) return true;
  return false;
}

/** What is said about a file that must not be changed. */
export const protectedText = "“{name}” is encrypted or password-protected. Encrypted PDFs cannot be edited here — remove the protection with the software that created it and try again.";

/** The ids of all files a job works with. */
export function filesOf(job: Job): string[] {
  if (job.do === "sample") return [];
  if (job.do === "merge") return job.parts.map(({ file }) => file);
  if (job.do === "pictures") return job.pictures.map(({ id }) => id);
  return job.do === "seal" ? [job.file, job.picture.id] : [job.file];
}
