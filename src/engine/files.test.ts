import { crc32 } from "node:zlib";
import { describe, expect, it } from "vitest";
import { inkOf, together } from "./ink";
import { ownNames, zip } from "./zip";

describe("a ZIP", () => {
  it("holds every file, byte for byte, under a name of its own", async () => {
    const files = [{ name: "map_1.pdf", bytes: Uint8Array.from([1, 2, 3]) }, { name: "地図.pdf", bytes: new Uint8Array(70000).fill(9) }, { name: "MAP_1.pdf", bytes: new Uint8Array() }];
    const whole = Buffer.from(await zip(files, new Date(2026, 11, 22, 14, 5, 8)).arrayBuffer());
    const end = whole.length - 22;
    expect(whole.readUInt32LE(end)).toBe(0x06054b50);
    expect(whole.readUInt16LE(end + 10)).toBe(3);
    let entry = whole.readUInt32LE(end + 16);
    const found: string[] = [];
    for (let index = 0; index < 3; index += 1) {
      expect(whole.readUInt32LE(entry)).toBe(0x02014b50);
      const [check, size, letters, at] = [whole.readUInt32LE(entry + 16), whole.readUInt32LE(entry + 24), whole.readUInt16LE(entry + 28), whole.readUInt32LE(entry + 42)];
      expect(whole.readUInt32LE(at)).toBe(0x04034b50);
      const data = whole.subarray(at + 30 + whole.readUInt16LE(at + 26), at + 30 + whole.readUInt16LE(at + 26) + size);
      expect(Buffer.compare(data, files[index].bytes)).toBe(0);
      expect(crc32(data)).toBe(check);
      // 14:05:08 on 22 December 2026.
      expect([whole.readUInt16LE(entry + 12) >> 11, (whole.readUInt16LE(entry + 12) >> 5) & 63, whole.readUInt16LE(entry + 14) & 31, whole.readUInt16LE(entry + 14) >> 9]).toEqual([14, 5, 22, 46]);
      found.push(whole.subarray(entry + 46, entry + 46 + letters).toString("utf8"));
      entry += 46 + letters;
    }
    expect(found).toEqual(["map_1.pdf", "地図.pdf", "MAP_1_2.pdf"]);
    expect(entry).toBe(end);
  });
  it("counts on when a name is taken", () => {
    expect(ownNames(["a.pdf", "a.pdf", "A.pdf", "a_2.pdf", "b"])).toEqual(["a.pdf", "a_2.pdf", "A_3.pdf", "a_2_2.pdf", "b"]);
  });
});

describe("white margins", () => {
  const page = (paper: number, draw: (x: number, y: number) => number | undefined) => Uint8ClampedArray.from({ length: 100 * 80 * 4 }, (_, index) => ((index & 3) === 3 ? 255 : (draw((index >> 2) % 100, Math.floor((index >> 2) / 100)) ?? paper)));
  it("end where the page begins to say something", () => {
    expect(inkOf(page(255, (x, y) => (x >= 20 && x < 70 && y >= 16 && y < 60 ? 0 : undefined)), 100, 80)).toEqual({ left: 0.2, top: 0.2, right: 0.7, bottom: 0.75 });
  });
  it("are found on grey paper too, and dust does not count", () => {
    expect(inkOf(page(228, (x, y) => (x >= 20 && x < 70 && y === 40 ? 40 : x === 3 && y === 3 ? 0 : undefined)), 100, 80)).toEqual({ left: 0.2, top: 0.5, right: 0.7, bottom: 0.5125 });
  });
  it("cover an empty page completely", () => {
    expect(inkOf(page(255, () => undefined), 100, 80)).toBeUndefined();
  });
  it("can be the same for all pages", () => {
    expect(together([{ left: 0.2, top: 0.1, right: 0.7, bottom: 0.5 }, undefined, { left: 0.1, top: 0.3, right: 0.6, bottom: 0.9 }])).toEqual({ left: 0.1, top: 0.1, right: 0.7, bottom: 0.9 });
    expect(together([undefined])).toBeUndefined();
  });
});
