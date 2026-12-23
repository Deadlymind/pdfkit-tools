import { describe, expect, it } from "vitest";
import { damaged, form, locked, PDFDocument, PDFName, PDFNumber, placesIn, plain, turned, wordsIn } from "../../e2e/papers";
import { makeSample } from "@/sample/make";
import { filesOf } from "./before";
import { type Job, run } from "./jobs";
import { troubleOf } from "./say";

const on = { file: "a", name: "map.pdf" };
const box = { x: 0, y: 0, width: 200, height: 200 };
/** 600 × 800 points for people. Large plans count in a unit of their own: with 2 the file says 300 × 400. */
const plan = async (unit: 1 | 2) => {
  const doc = await PDFDocument.create();
  const page = doc.addPage([600 / unit, 800 / unit]);
  page.drawText("Alpha", { x: 80 / unit, y: 680 / unit, size: 40 / unit });
  page.drawText("Omega", { x: 100 / unit, y: 120 / unit, size: 24 / unit });
  if (unit > 1) page.node.set(PDFName.of("UserUnit"), PDFNumber.of(unit));
  return doc.save();
};
/** One of each kind that works on a PDF. */
const jobs: Job[] = [
  { do: "merge", parts: [{ ...on, title: "One", pages: [0] }, { ...on, title: "Two", pages: [0] }], marks: true, odd: false },
  { do: "pick", ...on, pages: [0] },
  { do: "split", ...on, parts: [{ start: 0, end: 0 }] },
  { do: "rotate", ...on, turns: [90] },
  { do: "number", ...on, look: { labels: [{ page: 0, text: "1" }], corner: "bottom-center", size: 10, margin: 20, colour: "#000000", face: "helvetica" } },
  { do: "words", ...on, look: { text: "Draft", face: "helvetica", size: 40, colour: "#000000", opacity: 1, angle: 0, layout: "center", pages: [0] } },
  { do: "read", ...on },
  { do: "look", ...on },
  { do: "info", ...on, info: { title: "", author: "", subject: "", keywords: "", creator: "", producer: "", created: null, modified: null, others: [] } },
  { do: "sheets", ...on, look: { kind: "grid", paper: "a4", count: 2, order: "rows", reversed: false, margin: 0, lines: false } },
  { do: "crop", ...on, look: { frames: [box] } },
];
const names = jobs.map((job) => [job.do, job] as const);

describe("every job", () => {
  it.each(names)("says what is wrong with a protected or damaged file: %s", async (_, job) => {
    for (const [bytes, words] of [
      [locked(), "is encrypted or password-protected"],
      [damaged.stub(), "is not a valid PDF"],
      [damaged.other(), "is not a valid PDF"],
    ] as const) {
      const trouble = await run(job, { bytes: async () => bytes }).catch(troubleOf);
      expect((trouble as { text: string }).text).toContain(words);
      expect((trouble as { values: unknown }).values).toEqual({ name: "map.pdf" });
    }
  });
  it.each(names)("works with files whose list of parts is wrong: %s", async (_, job) => {
    const made = await run(job, { bytes: damaged.moved });
    if (job.do === "read") expect(made.info?.title).toBe("Sheet book");
    else for (const { bytes, pages } of made.files) expect(await wordsIn(bytes)).toHaveLength(pages);
  });
  it.each(names)("leaves the file it was given as it was: %s", async (_, job) => {
    for (const make of [turned, form, () => plain(2)]) {
      const bytes = await make();
      const before = Buffer.from(bytes);
      await run(job, { bytes: async () => bytes });
      expect(Buffer.compare(before, bytes)).toBe(0);
    }
  });
  it.each(names)("counts in the unit of the page: %s", async (_, job) => {
    const [own, usual] = await Promise.all([plan(2), plan(1)].map(async (file) => run(job, { bytes: () => file })));
    expect(own.sizes).toEqual(usual.sizes);
    for (const [index, { bytes }] of own.files.entries()) {
      const [here, there] = await Promise.all([placesIn(bytes), placesIn(usual.files[index].bytes)]);
      expect(here.map(({ text, angle }) => [text, angle])).toEqual(there.map(({ text, angle }) => [text, angle]));
      for (const [at, { x, y, size, page }] of here.entries()) {
        const other = there[at];
        for (const [one, two] of [[x, other.x], [y, other.y], [size, other.size], [page.width, other.page.width], [page.height, other.page.height]]) expect(one).toBeCloseTo(two, 1);
      }
    }
  });
  it("tells the size of every page as it is shown, and where the bookmarks lead", async () => {
    const book = await run({ do: "look", ...on }, { bytes: () => makeSample("book") });
    expect(book.sizes).toEqual(Array.from({ length: 8 }, () => ({ width: 420, height: 595 })));
    expect(book.chapters).toEqual([
      { title: "Why it never works", page: 1 },
      { title: "Six folds, in order", page: 2 },
      { title: "Who folded it wrong", page: 4 },
      { title: "Emergency folds", page: 5 },
      { title: "Declaration of surrender", page: 7 },
    ]);
    const sideways = await run({ do: "look", ...on }, { bytes: turned });
    const [upright, wide] = [{ width: 420, height: 595 }, { width: 595, height: 420 }];
    expect(sideways.sizes).toEqual([upright, wide, upright, wide, { width: 300, height: 400 }]);
  });
  it("names the files it needs", () => {
    expect(filesOf(jobs[0])).toEqual(["a", "a"]);
    expect(filesOf({ do: "seal", ...on, picture: { id: "p", name: "seal.png", kind: "png" }, look: { scale: 1, place: "center", margin: 0, opacity: 1, angle: 0, pages: [0] } })).toEqual(["a", "p"]);
    expect(filesOf({ do: "sample", which: "book" })).toEqual([]);
  });
});
