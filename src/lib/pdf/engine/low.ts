// Reading the objects of a PDF without trusting them: a wrong type counts as "not there".
import { decodePDFRawStream, PDFArray, PDFContentStream, PDFDict, type PDFDocument, PDFHexString, PDFInvalidObject, PDFName, PDFNumber, type PDFObject, PDFRawStream, PDFRef, PDFStream, PDFString } from "pdf-lib";

export const key = (name: string): PDFName => PDFName.of(name);
const at = (dict: PDFDict | undefined, name: string): PDFObject | undefined => dict?.lookup(key(name));

export function dictAt(dict: PDFDict | undefined, name: string): PDFDict | undefined {
  const one = at(dict, name);
  return one instanceof PDFDict ? one : undefined;
}
export function listAt(dict: PDFDict | undefined, name: string): PDFArray | undefined {
  const one = at(dict, name);
  return one instanceof PDFArray ? one : undefined;
}
export function streamAt(dict: PDFDict | undefined, name: string): PDFStream | undefined {
  const one = at(dict, name);
  return one instanceof PDFStream ? one : undefined;
}
export function nameAt(dict: PDFDict | undefined, name: string): string | undefined {
  const one = at(dict, name);
  return one instanceof PDFName ? one.decodeText() : undefined;
}
export function numberAt(dict: PDFDict | undefined, name: string): number | undefined {
  const one = at(dict, name);
  return one instanceof PDFNumber ? one.asNumber() : undefined;
}
export function refAt(dict: PDFDict | undefined, name: string): PDFRef | undefined {
  const one = dict?.get(key(name));
  return one instanceof PDFRef ? one : undefined;
}
export function textOf(one: PDFObject | undefined): string | undefined {
  if (!(one instanceof PDFString || one instanceof PDFHexString)) return undefined;
  try {
    return one.decodeText();
  } catch {
    return undefined;
  }
}
export const textAt = (dict: PDFDict | undefined, name: string): string | undefined => textOf(at(dict, name));

/** The entries of an array, looked up. */
export const itemsOf = (list: PDFArray | undefined): (PDFObject | undefined)[] => (list ? Array.from({ length: list.size() }, (_, index) => list.lookup(index)) : []);
export const numbersOf = (list: PDFArray | undefined): number[] => itemsOf(list).map((one) => (one instanceof PDFNumber ? one.asNumber() : Number.NaN));

/** The plain contents of a stream, or nothing when its packing is unknown. */
export function unpacked(stream: PDFStream | undefined): Uint8Array | undefined {
  try {
    if (stream instanceof PDFRawStream) return decodePDFRawStream(stream).decode();
    if (stream instanceof PDFContentStream) return stream.getUnencodedContents();
  } catch {
    // An unknown filter, or damaged data.
  }
  return undefined;
}

/** A stream that is still packed in its last way, such as a photo in a JPEG: how it is packed, and what is said about that. */
export function packedIn(stream: PDFStream | undefined): { way?: string; bytes: Uint8Array; look?: PDFDict } | undefined {
  if (!(stream instanceof PDFRawStream)) return undefined;
  const { dict, contents } = stream;
  const [filter, told] = [at(dict, "Filter"), at(dict, "DecodeParms")];
  const ways = filter instanceof PDFArray ? itemsOf(filter) : filter ? [filter] : [];
  const looks = told instanceof PDFArray ? itemsOf(told) : [told];
  const [way, look] = [ways.at(-1), looks[ways.length - 1]];
  let bytes: Uint8Array | undefined = contents;
  if (ways.length > 1) {
    const outer = dict.context.obj({});
    outer.set(key("Filter"), dict.context.obj(ways.slice(0, -1).map((one) => one ?? null)));
    if (told) outer.set(key("DecodeParms"), dict.context.obj(ways.slice(0, -1).map((_, index) => looks[index] ?? null)));
    bytes = unpacked(PDFRawStream.of(outer, contents));
  }
  return bytes && { way: way instanceof PDFName ? way.decodeText() : undefined, bytes, look: look instanceof PDFDict ? look : undefined };
}

/** All drawing instructions of a page as one piece. Undefined when a part of them cannot be read. */
export function drawingOf(contents: PDFObject | undefined): Uint8Array | undefined {
  const parts = contents instanceof PDFArray ? itemsOf(contents) : [contents];
  const read: Uint8Array[] = [];
  for (const part of parts) {
    if (!part) continue;
    const bytes = part instanceof PDFStream ? unpacked(part) : undefined;
    if (!bytes) return undefined;
    read.push(bytes, Uint8Array.of(10));
  }
  const whole = new Uint8Array(read.reduce((sum, { length }) => sum + length, 0));
  let from = 0;
  for (const bytes of read) {
    whole.set(bytes, from);
    from += bytes.length;
  }
  return whole;
}

/** Takes away every object that nothing in the document leads to: leftovers of earlier versions of the file. */
export function sweep(doc: PDFDocument): number {
  const { context } = doc;
  const everything = context.enumerateIndirectObjects();
  // An object that could not be read may point at others: then nothing is thrown away.
  if (everything.some(([, one]) => one instanceof PDFInvalidObject)) return 0;
  const { Root, Info, ID, Encrypt } = context.trailerInfo;
  const seen = new Set<PDFRef>();
  const queue: (PDFObject | undefined)[] = [Root, Info, ID, Encrypt];
  while (queue.length) {
    const one = queue.pop();
    if (one instanceof PDFRef) {
      if (seen.has(one)) continue;
      seen.add(one);
      queue.push(context.lookup(one));
    } else if (one instanceof PDFDict) for (const value of one.values()) queue.push(value);
    else if (one instanceof PDFArray) for (let index = 0; index < one.size(); index += 1) queue.push(one.get(index));
    else if (one instanceof PDFStream) queue.push(one.dict);
  }
  let gone = 0;
  for (const [ref] of everything) {
    if (seen.has(ref)) continue;
    context.delete(ref);
    gone += 1;
  }
  return gone;
}
