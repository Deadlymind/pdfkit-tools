import { describe, expect, it } from "vitest";
import { type Desk, filesOn, laid, lastWork, type Paper, type PictureItem, samples, sampleSeal, together, untouched, withAgain, without, withPapers, withWork, workOf } from "./desk";

const paper = (id: string, size = 1000): Paper => ({ id, name: `${id}.pdf`, size, pages: [{ width: 420, height: 595 }] });
const photo: PictureItem = { id: "photo", name: "photo.jpg", kind: "jpeg", width: 300, height: 200, size: 5 };
const ids = (desk: Desk) => desk.tray.map(({ id }) => id).join(" ");
const names = (desk: Desk) => filesOn(desk).map(({ id }) => id).sort().join(" ");
const many = (count: number, size?: number) => Array.from({ length: count }, (_, index) => paper(`p${index + 1}`, size));

describe("a desk", () => {
  it("keeps the last twelve papers, and the one that lies on it", () => {
    const eleven = withPapers(untouched, many(11), "p11");
    expect(eleven.tray).toHaveLength(11);
    expect(ids(withPapers(eleven, [paper("new"), paper("newer")]))).toBe("new newer p1 p2 p3 p4 p5 p6 p7 p8 p9 p10 p11");
    expect(ids(withPapers(eleven, [paper("new"), paper("newer")], "new"))).toBe("new newer p1 p2 p3 p4 p5 p6 p7 p8 p9 p10");
  });

  it("keeps 300 MB at most, but always the paper that is worked on", () => {
    const heavy = withPapers(untouched, many(3, 100_000_000), "p1");
    expect(ids(heavy)).toBe("p1 p2 p3");
    expect(ids(withPapers(heavy, [paper("p4", 100_000_000)], "p4"))).toBe("p4 p1 p2");
    expect(ids(withPapers(heavy, [paper("huge", 900_000_000)], "huge"))).toBe("huge");
  });

  it("keeps files together that were opened together, however many they are", () => {
    const twenty = many(20).map((one, place): Paper => ({ ...one, group: "g", place, ...(place === 3 ? { locked: "change" as const } : {}) }));
    const desk = laid(withPapers(withPapers(untouched, [paper("old")], "old"), twenty, "p1"), "p7");
    expect(desk.tray).toHaveLength(20);
    // In the order in which they were opened, and without the one that is protected.
    expect(together(desk, twenty[6]).map(({ id }) => id).join(" ")).toBe("p1 p2 p3 p5 p6 p7 p8 p9 p10 p11 p12 p13 p14 p15 p16 p17 p18 p19 p20");
    // They count like all others as soon as something else lies on the desk.
    const next = withPapers(desk, [paper("new")], "new");
    expect(next.tray).toHaveLength(12);
    expect(together(next, paper("new")).map(({ id }) => id)).toEqual(["new"]);
    expect(together(next, samples.book)).toEqual([]);
  });

  it("lets the papers go first that were not used for the longest time", () => {
    const full = laid(withPapers(untouched, many(12), "p1"), "p12");
    expect(full.on).toBe("p12");
    expect(ids(withPapers(full, [paper("new")], "new"))).toBe("new p12 p1 p2 p3 p4 p5 p6 p7 p8 p9 p10");
    expect(laid(full, "p12")).toBe(full);
    expect(laid(full, samples.letter.id).tray).toBe(full.tray);
  });

  it("names every file once that it or a tool needs, and none of the samples", () => {
    const thirteen = withPapers(untouched, many(13), "p1");
    expect(thirteen.tray).toHaveLength(12);
    const merge = withWork(thirteen, "merge-pdf", "", { files: [...many(13).map((one) => ({ key: one.id, id: one.id, paper: one, text: "" })), { key: "book", id: samples.book.id, paper: samples.book, text: "" }] });
    expect(filesOn(merge)).toHaveLength(13);
    expect(filesOn(merge).at(-1)).toMatchObject({ id: "p13", name: "p13.pdf", size: 1000 });
    const seal = withWork(withPapers(untouched, [paper("a")], "a"), "image-watermark", "a", { picture: photo, scale: 20 });
    expect(names(seal)).toBe("a photo");
    expect(names(withWork(seal, "image-watermark", "a", { picture: sampleSeal, scale: 20 }))).toBe("a");
    expect(names(withWork(untouched, "jpg-to-pdf", "", { files: [{ ...photo, key: "1" }, { ...photo, key: "2" }] }))).toBe("photo");
  });

  it("loses with a paper what the tools did to it, and gets it back with it", () => {
    const start = withPapers(untouched, [paper("a"), paper("b"), paper("c")], "b");
    const turned = { ...withWork(withWork(start, "rotate-pdf", "b", { turns: [90] }), "split-pdf", "a", { cuts: [1] }), open: { tool: "rotate-pdf" as const, on: "b", job: { do: "sample" as const, which: "book" as const }, name: "b_rotated.pdf" } };
    const gone = without(turned, ({ id }) => id === "b");
    expect([ids(gone), gone.on, gone.open]).toEqual(["a c", "a", null]);
    expect(workOf(gone, "rotate-pdf", "b")).toBeUndefined();
    expect(workOf(gone, "split-pdf", "a")).toEqual({ cuts: [1] });
    const later = withPapers(gone, [paper("d")], "d");
    const again = withAgain(later, turned, "b");
    expect([ids(again), again.on]).toEqual(["d b a c", "b"]);
    expect(workOf(again, "rotate-pdf", "b")).toEqual({ turns: [90] });
    expect(withAgain(again, turned, "b")).toBe(again);
    expect(without(turned, () => true).on).toBe(samples.book.id);
    expect(without(turned, () => false)).toBe(turned);
  });

  it("remembers the settings that a tool had the last time, for forty papers", () => {
    let desk = untouched;
    for (let index = 0; index < 45; index += 1) desk = withWork(desk, "rotate-pdf", `p${index}`, { step: index });
    expect(desk.work).toHaveLength(40);
    expect(lastWork(desk, "rotate-pdf")).toEqual({ step: 44 });
    expect(workOf(desk, "rotate-pdf", "p4")).toBeUndefined();
    const value = { step: 1 };
    const kept = withWork(desk, "rotate-pdf", "p7", value);
    expect(withWork(kept, "rotate-pdf", "p7", value)).toBe(kept);
    expect(kept.work).toHaveLength(40);
  });
});
