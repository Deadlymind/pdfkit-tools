// What a drawing needs stands in a list beside it: typefaces, pictures, patterns. Some programs write one list for all
// pages. A page that is taken out of such a document would bring the pictures of all the others along, where nobody
// sees them. So a list that others use as well is cut down to what its owner names.
import { type PDFContext, PDFDict, type PDFName, type PDFObject, PDFRef, PDFStream } from "pdf-lib";
import { namesIn } from "./drawing";
import { dictAt, key, nameAt, streamAt, unpacked } from "./low";

/** A name without the signs that stand for letters. */
const bare = (name: string): string => name.replace(/#([\da-f]{2})/gi, (_, code: string) => String.fromCharCode(Number.parseInt(code, 16)));
const lettersOf = (font: PDFDict): PDFStream[] => (dictAt(font, "CharProcs")?.keys() ?? []).flatMap((name) => streamAt(dictAt(font, "CharProcs"), name.decodeText()) ?? []);

/** The drawings that take their things from this owner's list. Undefined when nobody knows which they are, or one cannot be read. */
export function drawingsIn(owner: PDFObject): Uint8Array[] | undefined {
  const streams = owner instanceof PDFStream ? [owner] : owner instanceof PDFDict && nameAt(owner, "Subtype") === "Type3" ? lettersOf(owner) : [];
  const read = streams.flatMap((stream) => unpacked(stream) ?? []);
  return streams.length && read.length === streams.length ? read : undefined;
}

/** Drawings in this one, or this one itself, without a list of their own. They take their things from the one in which they stand. */
export function borrowers(one: PDFObject | undefined): PDFStream[] {
  const dict = one instanceof PDFStream ? one.dict : one;
  if (!(dict instanceof PDFDict)) return [];
  const mask = streamAt(dictAt(dict, "SMask"), "G");
  if (mask) return borrowers(mask);
  if (dictAt(dict, "Resources")) return [];
  if (one instanceof PDFStream) return nameAt(dict, "Subtype") === "Image" ? [] : [one];
  return lettersOf(dict);
}

/** The entries of a list that these drawings use, kind by kind. Undefined when nobody can tell. */
export function neededFrom(list: PDFDict, drawings: readonly Uint8Array[]): { kinds: Map<PDFName, PDFDict>; /** Nothing is left over. */ all: boolean } | undefined {
  const names = new Set<string>();
  const queue = [...drawings];
  for (let drawing = queue.pop(); drawing; drawing = queue.pop()) {
    for (const name of namesIn(drawing)) {
      if (names.has(name)) continue;
      names.add(name).add(bare(name));
      for (const kind of ["XObject", "Pattern", "Font", "ExtGState"])
        for (const stream of borrowers(dictAt(list, kind)?.lookup(key(name)))) {
          const more = unpacked(stream);
          if (!more) return undefined;
          queue.push(more);
        }
    }
  }
  const kinds = new Map<PDFName, PDFDict>();
  let all = true;
  for (const kind of list.keys()) {
    const entries = list.lookup(kind);
    if (!(entries instanceof PDFDict)) continue;
    const some = PDFDict.withContext(list.context);
    for (const [name, value] of entries.entries()) {
      const own = bare(name.asString().slice(1));
      // Colours that count for everything without being named.
      if (names.has(own) || /^Default(Gray|RGB|CMYK)$/.test(own)) some.set(name, value);
      else all = false;
    }
    kinds.set(kind, some);
  }
  return { kinds, all };
}

const counted = new WeakMap<PDFContext, Set<PDFRef>>();
/** Lists, parts of lists, and pictures and drawings in them, that more than one page or drawing can name. */
function sharedIn(context: PDFContext): Set<PDFRef> {
  const before = counted.get(context);
  if (before) return before;
  const [once, shared] = [new Set<PDFRef>(), new Set<PDFRef>()];
  /** Says whether it was there already: then everything in it is known to be shared, too. */
  const count = (one: PDFObject | undefined): boolean => {
    if (!(one instanceof PDFRef)) return false;
    if (once.has(one)) shared.add(one);
    return once.size === once.add(one).size;
  };
  for (const [, one] of context.enumerateIndirectObjects()) {
    const value = (one instanceof PDFStream ? one.dict : one instanceof PDFDict ? one : undefined)?.get(key("Resources"));
    if (!value || count(value)) continue;
    const list = context.lookup(value);
    if (!(list instanceof PDFDict)) continue;
    for (const part of list.values()) count(part);
    for (const kind of ["XObject", "Pattern"]) for (const entry of dictAt(list, kind)?.values() ?? []) count(entry);
  }
  counted.set(context, shared);
  return shared;
}

/** Whether a list, or something in it, also belongs to somebody else. */
export function isShared(context: PDFContext, value: PDFObject): boolean {
  const shared = sharedIn(context);
  const list = context.lookup(value);
  const has = (one: PDFObject | undefined) => one instanceof PDFRef && shared.has(one);
  return has(value) || (list instanceof PDFDict && (list.values().some(has) || ["XObject", "Pattern"].some((kind) => dictAt(list, kind)?.values().some(has))));
}
