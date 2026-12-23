import { describe, expect, it } from "vitest";
import { PDFDocument, turned } from "../../e2e/papers";
import { degrees, StandardFonts } from "pdf-lib";
import { piecesOf } from "./pieces";
import { type Block, furniture, type Piece, readPage, storedText, textOfBlock, wordCount } from "./reading";

const page = { width: 420, height: 595 };
const plain = { paragraphs: true, hyphens: true };
/** Lines under each other, each as one piece. */
const lines = (x: number, y: number, words: string[], size = 10, pitch = 14): Piece[] => words.map((text, index) => ({ text, x, y: y + index * pitch, width: text.length * size * 0.5, size }));
const all = (blocks: readonly Block[], look = plain) => blocks.map((block) => textOfBlock(block, look)).join("\n\n");
/** The way a word processor often stores two columns: line by line, across both. */
const woven = (...columns: Piece[][]): Piece[] => columns[0].flatMap((_, index) => columns.map((column) => column[index]).filter(Boolean));

const left = ["The first fold is the one that", "everybody remembers, and the", "one that was wrong all along,", "as the sea can tell you now.", "Turn the paper over and look", "for the coast before you go."];
const right = ["The second fold is where the", "friendships end, because two", "people hold the map and only", "one of them can read the rose", "in the corner, which is upside", "down, as it has always been."];

describe("the order of reading", () => {
  it("goes down one column after the other, also when the file is stored line by line", () => {
    const [text] = [all(readPage(woven(lines(30, 100, left), lines(220, 100, right)), page))];
    expect(text).toBe(`${left.join(" ")}\n\n${right.join(" ")}`);
  });
  it("reads what crosses the columns where it stands", () => {
    const head: Piece = { text: "How to refold a map without losing a friend", x: 30, y: 60, width: 360, size: 20 };
    const foot: Piece = { text: "Both columns are true. Neither of them has ever helped anybody.", x: 30, y: 220, width: 330, size: 10 };
    const found = readPage([foot, ...woven(lines(30, 100, left), lines(220, 100, right)), head], page);
    expect(found.map(({ lines: [first] }) => first.text.split(" ").slice(0, 3).join(" "))).toEqual(["How to refold", "The first fold", "The second fold", "Both columns are"]);
  });
  it("does not take the short last line of a wide paragraph for the beginning of a column", () => {
    const wide = lines(30, 60, ["This introduction runs across the whole width of the page, and only", "its end is short."]);
    const found = readPage([...wide, ...woven(lines(30, 104, left), lines(220, 104, right))], page);
    expect(found.map((block) => textOfBlock(block, plain))).toEqual([wide.map(({ text }) => text).join(" "), left.join(" "), right.join(" ")]);
  });
  it("puts a short title that stands above a wide paragraph after both columns", () => {
    const title: Piece = { text: "What is left", x: 30, y: 204, width: 90, size: 14 };
    const wide = lines(30, 222, ["This paragraph runs across the whole width of the page once again, so", "that nobody can say it belongs to a column."]);
    const found = readPage([...woven(lines(30, 100, left), lines(220, 100, right)), title, ...wide], page);
    expect(all(found)).toBe([left.join(" "), right.join(" "), title.text, wide.map(({ text }) => text).join(" ")].join("\n\n"));
  });
  it("reads what stands at the head and at the foot of a page before and after its columns", () => {
    const head: Piece[] = [{ text: "Chapter three", x: 30, y: 40, width: 65, size: 10 }, { text: "23", x: 380, y: 40, width: 10, size: 10 }];
    const foot: Piece = { text: "Harbour House", x: 30, y: 560, width: 65, size: 10 };
    const found = readPage([...head, ...woven(lines(30, 100, left), lines(220, 100, right)), foot], page);
    expect(all(found)).toBe(["Chapter three 23", left.join(" "), right.join(" "), foot.text].join("\n\n"));
  });
  it("lets a column be longer than the one beside it", () => {
    const more = [...left, "And where the coast has been, there", "is a crease now, which is not on", "any other map of the world."];
    expect(all(readPage(woven(lines(30, 100, more), lines(220, 100, right)), page)).replace(/\s+/g, " ")).toBe([...more, ...right].join(" "));
  });
  it("reads columns from the right where people write from the right", () => {
    const one = ["الخريطة الأولى على الطاولة", "والثانية تحت الكرسي هنا", "ولا أحد يعرف أين الثالثة"];
    const two = ["المدينة في الزاوية العليا", "والبحر في الزاوية الأخرى", "والطريق بينهما طويل جدا"];
    const found = readPage(woven(lines(30, 100, two), lines(220, 100, one)), page);
    expect(found.map(({ lines: [first] }) => first.text)).toEqual([one[0], two[0]]);
  });
  it("keeps the rows of a table, with a tab between the cells", () => {
    const cells = [["Fold", "Tries", "Tears"], ["Valley", "3", "0"], ["Mountain", "14", "2"], ["Regret", "61", "9"]];
    const pieces = cells.flatMap((row, line) => row.map((text, column) => ({ text, x: 40 + column * 120, y: 100 + line * 16, width: text.length * 5, size: 10 })));
    const [table, ...rest] = readPage(pieces, page);
    expect(rest).toHaveLength(0);
    expect(table.kind).toBe("table");
    expect(textOfBlock(table, plain)).toBe("Fold\tTries\tTears\nValley\t3\t0\nMountain\t14\t2\nRegret\t61\t9");
  });
  it("leaves an empty cell of a table empty", () => {
    const pieces: Piece[] = [["Fold", "Tries", "Tears"], ["Valley", "", "0"], ["Mountain", "14", "2"], ["Regret", "61", "9"]].flatMap((row, line) => row.flatMap((text, column) => (text ? [{ text, x: 40 + column * 120, y: 100 + line * 16, width: text.length * 5, size: 10 }] : [])));
    expect(textOfBlock(readPage(pieces, page)[0], plain).split("\n")[1]).toBe("Valley\t\t0");
  });
  it("keeps the number and the text of a list together", () => {
    const pieces = [1, 2, 3].flatMap((number, index) => [
      { text: `${number}.`, x: 40, y: 100 + index * 16, width: 8, size: 10 },
      { text: ["Open the map completely.", "Find the panel with the title.", "Fold it in half, away from you."][index], x: 62, y: 100 + index * 16, width: 150, size: 10 },
    ]);
    expect(all(readPage(pieces, page))).toBe("1. Open the map completely.\n\n2. Find the panel with the title.\n\n3. Fold it in half, away from you.");
  });
  it("puts divided words together and keeps real hyphens", () => {
    const words = ["The cartogra-", "pher wrote it down in her note-", "book, next to the Anglo-", "Saxon chart of the bay."];
    expect(all(readPage(lines(40, 100, words), page))).toBe("The cartographer wrote it down in her notebook, next to the Anglo-Saxon chart of the bay.");
    expect(all(readPage(lines(40, 100, words), page), { paragraphs: false, hyphens: true })).toBe(words.join("\n"));
  });
  it("begins a new paragraph after a gap, after a short last line and at an indent", () => {
    const block = [...lines(40, 100, ["The first paragraph has a line that is long enough", "and one that is short."]), ...lines(40, 128, ["The second one begins right under it, at the same", "distance as every other line of the page."]), ...lines(40, 176, ["The third one stands further down on the page here."])];
    expect(all(readPage(block, page)).split("\n\n")).toHaveLength(3);
    const apart = [...lines(40, 100, ["What the coast is made of, and who is to"]), ...lines(40, 132, ["blame for it: a list of all the people who", "were in the car when the wind took the map"])];
    expect(all(readPage(apart, page)).split("\n\n")).toHaveLength(2);
    const indented = [...lines(52, 100, ["Every paragraph of this text begins a little further"]), ...lines(40, 114, ["to the right than the lines that come after it do, and", "so there is no need to leave a gap anywhere on paper"]), ...lines(52, 142, ["which saves about one sheet of paper in every eleven"]), ...lines(40, 156, ["and a great deal of string, if anybody is counting it"])];
    expect(all(readPage(indented, page)).split("\n\n")).toHaveLength(2);
  });
  it("adds spaces only where there is room for one", () => {
    const pieces: Piece[] = [{ text: "Fold", x: 40, y: 100, width: 20, size: 10 }, { text: "ing", x: 60.2, y: 100, width: 14, size: 10 }, { text: "maps", x: 77, y: 100, width: 22, size: 10 }];
    expect(all(readPage(pieces, page))).toBe("Folding maps");
    const japanese: Piece[] = [{ text: "地図を", x: 40, y: 100, width: 30, size: 10 }, { text: "たたむ", x: 73, y: 100, width: 30, size: 10 }];
    expect(all(readPage(japanese, page))).toBe("地図をたたむ");
  });
  it("puts a small raised figure into its line", () => {
    const pieces: Piece[] = [{ text: "The coast is long", x: 40, y: 100, width: 80, size: 10 }, { text: "2", x: 120.5, y: 96, width: 3, size: 6 }, { text: "and wet.", x: 127, y: 100, width: 40, size: 10 }];
    expect(readPage(pieces, page)[0].lines).toHaveLength(1);
  });
  it("reads text that runs up the page after the rest, and tells where it stood", () => {
    const side: Piece = { text: "Printed on the back of another map", x: 20, y: 500, width: 200, size: 8, angle: 270 };
    const found = readPage([side, ...lines(60, 100, left)], page);
    expect(found.map(({ angle }) => angle)).toEqual([0, 270]);
    expect(found[1].top).toBeCloseTo(300, 0);
    expect(found[1].bottom).toBeCloseTo(500, 0);
    expect(found[1].left).toBeLessThan(20);
    expect(found[1].right).toBeGreaterThan(20);
  });
  it("knows what comes back on every page", () => {
    const pages = [1, 2, 3, 4].map((number) => ({ size: page, blocks: readPage([{ text: "Refolding, volume 2", x: 40, y: 30, width: 90, size: 8 }, ...lines(40, 100, left.map((line) => `${line} ${number}`)), { text: `Page ${number}`, x: 200, y: 575, width: 25, size: 8 }], page) }));
    const found = furniture(pages);
    expect([...found].map(({ text }) => text).sort()).toEqual(["Page 1", "Page 2", "Page 3", "Page 4", ...Array.from({ length: 4 }, () => "Refolding, volume 2")]);
    expect(furniture(pages.slice(0, 2)).size).toBe(0);
  });
  it("can also give the order in the file", () => {
    expect(storedText(woven(lines(30, 100, left.slice(0, 2)), lines(220, 100, right.slice(0, 2))))).toBe(`${left[0]} ${right[0]}\n${left[1]} ${right[1]}`);
  });
  it("counts words in any script", () => {
    expect(wordCount("Fold it, don't cut it.")).toBe(5);
    expect(wordCount("")).toBe(0);
    expect(wordCount("地図をたたむ")).toBeGreaterThan(1);
  });
});

/** The text of a real file, read by PDF.js. */
async function read(bytes: Uint8Array): Promise<Block[][]> {
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true, verbosity: 0 });
  const doc = await task.promise;
  const pages: Block[][] = [];
  for (let number = 1; number <= doc.numPages; number += 1) {
    const one = await doc.getPage(number);
    const view = one.getViewport({ scale: 1 });
    pages.push(readPage(piecesOf((await one.getTextContent()).items, view), view));
  }
  await task.destroy();
  return pages;
}

describe("the text of a file", () => {
  it("is found on turned and cut pages", async () => {
    const pages = await read(await turned());
    expect(pages.map((blocks) => all(blocks))).toEqual(["Turned 0", "Turned 90", "Turned 180", "Turned 270", "Inside the frame"]);
    expect(pages.map(([block]) => block.angle)).toEqual([0, 90, 180, 270, 0]);
  });
  it("comes in columns also when the page lies on its side", async () => {
    const doc = await PDFDocument.create();
    const font = await doc.embedFont(StandardFonts.Helvetica);
    const sheet = doc.addPage([595, 420]);
    sheet.setRotation(degrees(90));
    left.forEach((_, index) => {
      sheet.drawText(left[index], { x: 60, y: 320 - index * 14, size: 10, font });
      sheet.drawText(right[index], { x: 300, y: 320 - index * 14, size: 10, font });
    });
    const [blocks] = await read(await doc.save());
    expect(all(blocks)).toBe(`${left.join(" ")}\n\n${right.join(" ")}`);
    expect(blocks[0].angle).toBe(90);
  });
});
