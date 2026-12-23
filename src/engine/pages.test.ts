import { type PDFDict, type PDFPage, PDFRawStream } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { attachedTo, damaged, form, inherited, insides, layers, locked, oneList, PDFDocument, PDFName, placesIn, plain, turned, wordsIn } from "../../e2e/papers";
import { load } from "./document";
import { dictAt, itemsOf, listAt, nameAt, numberAt, textAt } from "./low";
import { merge, pick, rotate, split } from "./pages";

const open = (bytes: Uint8Array, name = "file.pdf") => load(bytes, name);
const again = (bytes: Uint8Array) => PDFDocument.load(bytes, { updateMetadata: false });

describe("opening", () => {
  it("says which file is protected and which is damaged", async () => {
    await expect(open(locked(), "tax.pdf")).rejects.toThrow("is encrypted");
    await expect(open(damaged.stub(), "x.pdf")).rejects.toThrow("not a valid PDF");
    await expect(open(damaged.other(), "x.pdf")).rejects.toThrow("not a valid PDF");
    await expect(open(await damaged.half(), "x.pdf")).rejects.toThrow("not a valid PDF");
  });
  it("opens a file whose list of parts is wrong", async () => {
    expect((await open(await damaged.moved())).getPageCount()).toBe(3);
  });
});

describe("pages in a new order", () => {
  it("keeps the chosen pages in the order they were given", async () => {
    const { bytes, pages } = await pick(await open(await plain(6)), [4, 0, 2]);
    expect(pages).toBe(3);
    expect(await wordsIn(bytes)).toEqual(["Sheet 5", "Sheet 1", "Sheet 3"]);
    const doc = await again(bytes);
    expect(doc.getTitle()).toBe("Sheet book");
    expect(doc.getAuthor()).toBe("Olive Marrow");
  });
  it("keeps the turn and the visible part of each page", async () => {
    const { bytes } = await pick(await open(await turned()), [4, 1]);
    const [cut, side] = (await again(bytes)).getPages();
    expect(cut.getCropBox()).toEqual({ x: 100, y: 200, width: 300, height: 400 });
    expect(side.getRotation().angle).toBe(90);
  });
  it("keeps what a page has from the list it was in", async () => {
    const { bytes } = await pick(await open(await inherited()), [1]);
    const [page] = (await again(bytes)).getPages();
    expect([page.getWidth(), page.getHeight(), page.getRotation().angle]).toEqual([500, 700, 90]);
    expect(await wordsIn(bytes)).toEqual(["Heir 2"]);
  });
  it("leaves nothing of the other pages behind", async () => {
    const { bytes } = await pick(await open(await form()), [0]);
    const inside = await insides(bytes);
    expect(inside).toContain("Form page 1");
    expect(inside).not.toContain("Form page 2");
    expect(inside).not.toContain("SECRET-41000");
    expect(inside).not.toContain("SECRET-COMMENT");
    expect(inside).not.toContain("Chapter 2");
  });
  it("leaves nothing behind that only stands in a list for all pages", async () => {
    for (const where of ["pages", "tree"] as const) {
      const file = await open(await oneList(where));
      /** The words, and how high the pictures are. */
      const seen = async ({ bytes }: { bytes: Uint8Array }) => {
        const pictures = (await again(bytes)).context.enumerateIndirectObjects().flatMap(([, one]) => (one instanceof PDFRawStream && nameAt(one.dict, "Subtype") === "Image" ? [numberAt(one.dict, "Height")] : []));
        return [await wordsIn(bytes), pictures.sort(), (await insides(bytes)).includes("TOPSECRET")];
      };
      expect(await seen(await pick(file, [0]))).toEqual([["Page 1"], [1], false]);
      expect(await seen(await pick(file, [2]))).toEqual([["Page 3"], [3], false]);
      expect(await seen(await pick(file, [2, 1]))).toEqual([["Page 3", "Page 2 TOPSECRET"], [2, 3], true]);
      expect(await seen(await pick(file, [2, 1, 0]))).toEqual([["Page 3", "Page 2 TOPSECRET", "Page 1"], [1, 2, 3], true]);
      expect(await seen(await merge([{ doc: file, pages: [2], title: "One" }, { doc: file, pages: [0], title: "Two" }]))).toEqual([["Page 3", "Page 1"], [1, 3], false]);
      const parts = await split(file, [{ start: 0, end: 0 }, { start: 1, end: 2 }]);
      expect(await Promise.all(parts.map(seen))).toEqual([[["Page 1"], [1], false], [["Page 2 TOPSECRET", "Page 3"], [2, 3], true]]);
    }
  });
  it("refuses pages that do not exist, and none at all", async () => {
    const doc = await open(await plain(2));
    await expect(pick(doc, [])).rejects.toThrow("Select at least one page");
    await expect(pick(doc, [2])).rejects.toThrow("does not match");
  });
});

describe("what belongs to the pages", () => {
  it("keeps form fields alive, with their values", async () => {
    const { bytes } = await pick(await open(await form()), [2, 0, 1]);
    const fields = (await again(bytes)).getForm();
    expect(fields.getFields().map((field) => field.getName()).sort()).toEqual(["agree", "name", "person.city", "person.salary"]);
    expect(fields.getTextField("name").getText()).toBe("Olive Marrow");
    expect(fields.getCheckBox("agree").isChecked()).toBe(true);
  });
  it("keeps a field that stood on two pages when one of them goes", async () => {
    const { bytes } = await pick(await open(await form()), [1]);
    const fields = (await again(bytes)).getForm();
    expect(fields.getFields().map((field) => field.getName()).sort()).toEqual(["name", "person.salary"]);
    expect(fields.getTextField("name").acroField.getWidgets().length).toBe(1);
  });
  it("points links and bookmarks at the pages in their new place", async () => {
    const { bytes } = await pick(await open(await form()), [2, 0]);
    const doc = await again(bytes);
    const [last, first] = doc.getPages();
    const links = itemsOf(listAt(first.node, "Annots")).filter((one) => nameAt(one as never, "Subtype") === "Link");
    // The link to page 2 is gone, the one by name leads to page 3, the one to the web is as it was.
    expect(links.length).toBe(2);
    expect(listAt(links[0] as never, "Dest")?.get(0)).toBe(last.ref);
    expect(nameAt(dictAt(links[1] as never, "A"), "S")).toBe("URI");
    const marks = dictAt(doc.catalog, "Outlines");
    const chapter = dictAt(marks, "First");
    expect(textAt(chapter, "Title")).toBe("Chapter 1");
    expect(listAt(chapter, "Dest")?.get(0)).toBe(first.ref);
    expect(textAt(dictAt(chapter, "Next"), "Title")).toBe("Chapter 3");
  });
  it("keeps a layer switched off", async () => {
    const { bytes } = await pick(await open(await layers()), [0]);
    const doc = await again(bytes);
    const off = itemsOf(listAt(dictAt(dictAt(doc.catalog, "OCProperties"), "D"), "OFF"));
    expect(off.map((one) => textAt(one as never, "Name"))).toEqual(["Hidden"]);
  });
  it("takes attached files along when all pages go, and says so when it leaves them out", async () => {
    const doc = await PDFDocument.load(await plain(3));
    await doc.attach(new TextEncoder().encode("Sand and salt"), "recipe.txt", { mimeType: "text/plain" });
    const file = await doc.save();
    const sorted = await pick(await open(file), [2, 1, 0]);
    expect(await attachedTo(sorted.bytes)).toEqual({ "recipe.txt": "Sand and salt" });
    expect(sorted.notes).toEqual([]);
    const some = await pick(await open(file), [0, 1]);
    expect(await attachedTo(some.bytes)).toEqual({});
    expect(some.notes).toEqual(["attachments"]);
    const both = await merge([{ doc: await open(file), pages: [1], title: "One" }, { doc: await open(await plain(1)), pages: [0], title: "Two" }]);
    expect(await attachedTo(both.bytes)).toEqual({ "recipe.txt": "Sand and salt" });
  });
});

describe("merging", () => {
  it("puts files one after the other, each with its bookmark", async () => {
    const parts = [
      { doc: await open(await plain(2, "Map")), pages: [0, 1], title: "Map" },
      { doc: await open(await plain(3, "Letter")), pages: [2, 0], title: "Letter" },
    ];
    const { bytes, pages } = await merge(parts);
    expect(pages).toBe(4);
    expect(await wordsIn(bytes)).toEqual(["Map 1", "Map 2", "Letter 3", "Letter 1"]);
    const doc = await again(bytes);
    const second = dictAt(dictAt(dictAt(doc.catalog, "Outlines"), "First"), "Next");
    expect(textAt(second, "Title")).toBe("Letter");
    expect(listAt(second, "Dest")?.get(0)).toBe(doc.getPage(2).ref);
  });
  it("keeps the values of two forms with the same field names apart", async () => {
    const parts = await Promise.all(["Olive Marrow", "Basil Thyme"].map(async (owner) => ({ doc: await open(await form(owner)), pages: [0], title: owner })));
    const fields = (await again((await merge(parts)).bytes)).getForm();
    expect(fields.getTextField("name").getText()).toBe("Olive Marrow");
    expect(fields.getTextField("name_2").getText()).toBe("Basil Thyme");
  });
  it("repeats a page that is named twice, with its links and its fields", async () => {
    const parts = [
      { doc: await open(await form("Olive Marrow")), pages: [2, 0, 0], title: "Form" },
      { doc: await open(await plain(1, "Map")), pages: [0], title: "Map" },
    ];
    const { bytes } = await merge(parts);
    expect((await wordsIn(bytes)).map((words) => words.slice(0, 11))).toEqual(["Form page 3", "Form page 1", "Form page 1", "Map 1"]);
    const doc = await again(bytes);
    const [last, first, second] = doc.getPages();
    expect(new Set([last.ref, first.ref, second.ref]).size).toBe(3);
    const kinds = (page: PDFPage) => (page.node.Annots()?.asArray() ?? []).map((one) => String((doc.context.lookup(one) as PDFDict).get(PDFName.of("Subtype")))).sort();
    expect(kinds(second)).toEqual(kinds(first));
    expect(kinds(first)).toContain("/Widget");
    expect(doc.getForm().getTextField("name").getText()).toBe("Olive Marrow");
  });
  it("begins each file on a new sheet when asked", async () => {
    const parts = [
      { doc: await open(await plain(1, "Map")), pages: [0], title: "Map" },
      { doc: await open(await plain(1, "Letter")), pages: [0], title: "Letter" },
    ];
    expect(await wordsIn((await merge(parts, { odd: true })).bytes)).toEqual(["Map 1", "", "Letter 1"]);
  });
  it("needs two files", async () => {
    await expect(merge([{ doc: await open(await plain(1)), pages: [0], title: "One" }])).rejects.toThrow("at least two");
  });
});

describe("splitting", () => {
  it("makes one file for each part", async () => {
    const files = await split(await open(await plain(5)), [{ start: 0, end: 1 }, { start: 3, end: 4 }]);
    expect(await Promise.all(files.map(({ bytes }) => wordsIn(bytes)))).toEqual([["Sheet 1", "Sheet 2"], ["Sheet 4", "Sheet 5"]]);
  });
});

describe("turning", () => {
  it("adds to the turn a page already has, and leaves the others alone", async () => {
    const { bytes } = await rotate(await open(await turned()), [90, 90, 0, 180, 270]);
    expect((await again(bytes)).getPages().map((page) => page.getRotation().angle)).toEqual([90, 180, 180, 90, 270]);
    const [text] = await placesIn(bytes, 1);
    // Text that ran to the right now runs down.
    expect([text.text, text.angle]).toEqual(["Turned 0", 270]);
  });
  it("keeps the rest of the document as it was", async () => {
    const doc = await again((await rotate(await open(await form()), [90, 0, 0])).bytes);
    expect(doc.getForm().getTextField("person.salary").getText()).toBe("SECRET-41000");
    expect(doc.catalog.has(PDFName.of("Outlines"))).toBe(true);
  });
});
