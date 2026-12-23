// What the numbers in a picture mean. Phones count their colours in a wider range than a PDF expects. Without the note
// that says so, the profile, their photos come out pale.
import type { PDFContext, PDFDocument, PDFObject, PDFRef } from "pdf-lib";

const known = new WeakMap<PDFContext, Map<string, PDFRef>>();
const names = { 1: "DeviceGray", 3: "DeviceRGB" } as const;

/** Whether a PDF can work with this profile, and whether it says more than a PDF assumes anyway. */
function isUseful(profile: Uint8Array, parts: 1 | 3): boolean {
  if (profile.length < 132 || profile.length > 2 ** 20) return false;
  const text = new TextDecoder("latin1").decode(profile);
  const size = new DataView(profile.buffer, profile.byteOffset).getUint32(0);
  const fits = size === profile.length && profile[8] <= 4 && text.slice(36, 40) === "acsp" && ["scnr", "mntr", "prtr", "spac"].includes(text.slice(12, 16)) && text.slice(16, 20) === (parts === 1 ? "GRAY" : "RGB ");
  // Newer profiles write their name with two bytes for each letter.
  return fits && !text.replaceAll("\0", "").includes("sRGB");
}

/** The colours of a picture with one or three numbers for each point. Pictures with the same profile share it. */
export function spaceFor({ context }: PDFDocument, parts: 1 | 3, profile?: Uint8Array): PDFObject {
  if (!profile || !isUseful(profile, parts)) return context.obj(names[parts]);
  const mine = known.get(context) ?? new Map<string, PDFRef>();
  known.set(context, mine);
  const id = new TextDecoder("latin1").decode(profile);
  const ref = mine.get(id) ?? context.register(context.flateStream(profile, { N: parts, Alternate: names[parts] }));
  mine.set(id, ref);
  return context.obj(["ICCBased", ref]);
}
