import { describe, expect, it } from "vitest";
import { insides, locked, PDFDocument, PDFName, plain, wordsIn } from "../../e2e/papers";
import { load } from "./document";
import { type Info, readInfo, writeInfo } from "./info";

const open = (bytes: Uint8Array) => load(bytes, "file.pdf");
const none: Omit<Info, "packet"> = { title: "", author: "", subject: "", keywords: "", creator: "", producer: "", created: null, modified: null, others: [] };

/** With an entry of a word processor and a second copy in XMP. */
async function full(): Promise<Uint8Array> {
  const doc = await PDFDocument.load(await plain(1));
  const { context } = doc;
  doc.setSubject("Folding");
  doc.setCreationDate(new Date("2026-02-03T04:05:06Z"));
  const list = context.lookup(context.trailerInfo.Info) as import("pdf-lib").PDFDict;
  list.set(PDFName.of("Company"), context.obj(PDFName.of("Lintel & Sons")));
  doc.catalog.set(PDFName.of("Metadata"), context.register(context.stream("<x:xmpmeta><dc:creator>Olive Marrow</dc:creator></x:xmpmeta>", { Type: "Metadata", Subtype: "XML" })));
  return doc.save();
}

describe("what a file says about itself", () => {
  it("is read as it stands there", async () => {
    expect(readInfo(await open(await full()))).toMatchObject({
      title: "Sheet book",
      author: "Olive Marrow",
      subject: "Folding",
      created: Date.parse("2026-02-03T04:05:06Z"),
      others: [{ name: "Company", value: "Lintel & Sons" }],
      packet: true,
    });
  });
  it("is replaced, in any script", async () => {
    const { bytes } = await writeInfo(await open(await full()), { ...none, title: "地図の本", keywords: "a, b", created: 0, others: [{ name: "Company", value: "" }] });
    const info = readInfo(await open(bytes));
    expect(info).toMatchObject({ title: "地図の本", author: "", keywords: "a, b", created: 0, modified: null, packet: false, others: [{ name: "Company", value: "Lintel & Sons" }] });
    expect(await wordsIn(bytes)).toEqual(["Sheet 1"]);
  });
  it("is gone from the file when it is cleared", async () => {
    const { bytes } = await writeInfo(await open(await full()), none);
    expect(readInfo(await open(bytes))).toEqual({ ...none, packet: false });
    const inside = await insides(bytes);
    expect(inside).toContain("Sheet 1");
    for (const word of ["Olive Marrow", "Lintel", "Folding"]) expect(inside).not.toContain(word);
  });
  it("cannot be changed in a protected file", async () => {
    await expect(open(locked())).rejects.toThrow("encrypted");
  });
});
