import { PDFDocument, StandardFonts } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { faces } from "./place";
import { canWrite, widthOf } from "./widths";

const names = { helvetica: StandardFonts.Helvetica, "helvetica-bold": StandardFonts.HelveticaBold, times: StandardFonts.TimesRomanBold, courier: StandardFonts.CourierBold };

describe("widths of letters", () => {
  it("agrees with the measures of the typefaces for every single letter", async () => {
    const doc = await PDFDocument.create();
    for (const face of faces) {
      const font = await doc.embedFont(names[face]);
      for (let code = 32; code < 0x2200; code += 1) {
        const letter = String.fromCodePoint(code);
        if (!canWrite(letter)) continue;
        expect(widthOf(letter, face), `${face} ${letter}`).toBeCloseTo(font.widthOfTextAtSize(letter, 1), 3);
      }
    }
  });
  it("adds letter after letter, as they are drawn", () => {
    // Helvetica: A and V 667 each. A program that moves pairs closer would say less.
    expect(widthOf("AVAV", "helvetica")).toBeCloseTo(4 * 0.667, 6);
    expect(widthOf("11", "helvetica")).toBeCloseTo(2 * 0.556, 6);
    expect(widthOf("iiii", "courier")).toBeCloseTo(2.4, 6);
  });
  it("knows what the typefaces cannot write", () => {
    expect(canWrite("Entwurf für Zoë – 12 €")).toBe(true);
    expect(canWrite("مسودة")).toBe(false);
    expect(canWrite("草案")).toBe(false);
    expect(canWrite("Černá")).toBe(false);
  });
});
