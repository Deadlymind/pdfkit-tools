import { afterEach, describe, expect, it } from "vitest";
import { setDictionary } from "@/i18n";
import { said, told } from "./say";

afterEach(() => setDictionary("en", {}));

describe("the name of a file in a sentence", () => {
  it("is left alone as long as it is short", () => {
    expect(told("minutes of the third meeting, signed.pdf")).toBe("minutes of the third meeting, signed.pdf");
  });
  it("keeps its beginning and its end when it is long", () => {
    expect(told("Hausordnung und Nutzungsbedingungen der Wohnanlage Sonnenhang 2026 (endgültig).pdf")).toBe("Hausordnung und Nutzungsbe…endgültig).pdf");
  });
  it("is one piece in a language that runs from right to left", () => {
    setDictionary("ar", {});
    expect(said({ text: "“{name}” is empty.", values: { name: "plan (2).pdf" } })).toBe("“\u2068plan (2).pdf\u2069” is empty.");
  });
});
