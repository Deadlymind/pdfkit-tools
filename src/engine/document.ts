// Opening and writing PDF files.
import { PDFDocument } from "pdf-lib";
import { looksLikePdf, protectedText } from "./before";
import { sweep } from "./low";
import { Trouble } from "./say";

const quick = Number.POSITIVE_INFINITY;
export async function load(bytes: Uint8Array, name: string): Promise<PDFDocument> {
  if (!looksLikePdf(bytes)) throw new Trouble("“{name}” is not a valid PDF or it is damaged and cannot be read.", { name });
  let doc: PDFDocument;
  try {
    // The producer and the dates of the original are not ours to change.
    doc = await PDFDocument.load(bytes, { updateMetadata: false, parseSpeed: quick });
  } catch (error) {
    const { message = "" } = error as Error;
    if (/encrypted/i.test(message)) throw new Trouble(protectedText, { name });
    throw new Trouble("“{name}” is not a valid PDF or it is damaged and cannot be read.", { name });
  }
  try {
    if (doc.getPageCount()) return doc;
  } catch {
    // The list of pages itself is broken.
  }
  throw new Trouble("“{name}” is not a valid PDF or it is damaged and cannot be read.", { name });
}

/** The finished file. What nothing leads to any more is left out. */
export async function write(doc: PDFDocument): Promise<Uint8Array> {
  try {
    await doc.flush();
    sweep(doc);
    return await doc.save({ useObjectStreams: true, objectsPerTick: quick, updateFieldAppearances: false });
  } catch (error) {
    if (error instanceof RangeError) throw error;
    throw new Trouble("The PDF could not be saved. The document structure may be damaged.");
  }
}
