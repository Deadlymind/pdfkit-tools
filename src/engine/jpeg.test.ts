import { describe, expect, it } from "vitest";
import { png } from "../../e2e/samples";
import type { Window } from "./frame";
import { cutJpeg, headOf } from "./jpeg";

const bytesOf = (text: string) => new Uint8Array(Buffer.from(text, "base64"));
// Written by libjpeg, 48 × 48 points in nine groups: a calm picture, the same one in several passes, one that is like it
// in the middle and loud everywhere else, and one without colours.
const calm = bytesOf("/9j/2wBDAA4KCw0LCQ4NDA0QDw4RFiQXFhQUFiwgIRokNC43NjMuMjI6QVNGOj1OPjIySGJJTlZYXV5dOEVmbWVabFNbXVn/2wBDAQ8QEBYTFioXFypZOzI7WVlZWVlZWVlZWVlZWVlZWVlZWVlZWVlZWVlZWVlZWVlZWVlZWVlZWVlZWVlZWVlZWVn/wAARCAAwADADASIAAhEBAxEB/8QAGAAAAwEBAAAAAAAAAAAAAAAAAwQFBgL/xAAaEAADAQEBAQAAAAAAAAAAAAAAAQMSBAUR/8QAGAEAAwEBAAAAAAAAAAAAAAAAAAEEAgX/xAAaEQADAQEBAQAAAAAAAAAAAAAAAgQRAxIB/9oADAMBAAIRAxEAPwCzKzwI99nljcpvAj3zeWZonX0US0rhmu2r0wXNV7R12zemC5pvaLJJ1wdVK4anzrP4iu7PBF86b+IrubwFc64R8KV9DspLAj3yWWUI0WBHvoss4tFDeglmbDK9slpg+aS2g3bRaYPmotoskobB1TNho/OkviK7ksErzqL4iu6LAV0NhJwmb0To1eBHvq8sdjN4Ee+byzVHBfR1JavmGY7avTBc1XtBO2b0wXNN7RbJwXB1VLhp/Oq/iK7q8Efzpv4is5vAV8Ewj4VfPR//2Q==");
const inPasses = bytesOf("/9j/2wBDAA4KCw0LCQ4NDA0QDw4RFiQXFhQUFiwgIRokNC43NjMuMjI6QVNGOj1OPjIySGJJTlZYXV5dOEVmbWVabFNbXVn/2wBDAQ8QEBYTFioXFypZOzI7WVlZWVlZWVlZWVlZWVlZWVlZWVlZWVlZWVlZWVlZWVlZWVlZWVlZWVlZWVlZWVlZWVn/wgARCAAwADADASIAAhEBAxEB/8QAGAAAAwEBAAAAAAAAAAAAAAAAAgMEBQH/xAAXAQEBAQEAAAAAAAAAAAAAAAADAAEE/9oADAMBAAIQAxAAAAGxDkYmYPQa1a4rIXIoRxWUJi26VctcM6HI3qzAIW3Tsjrh/8QAGBABAQEBAQAAAAAAAAAAAAAAAAECAxH/2gAIAQEAAQUClbrdZrnXqRuNxmOceJG43GY5x4lbrdZrnXqVut1mudepG43GY5x4/8QAGREBAQEBAQEAAAAAAAAAAAAAAwABAhEh/9oACAEDAQE/ASTJUy4TPYj2U9uD32JZVy4X7f/EABgRAAMBAQAAAAAAAAAAAAAAAAABAwIR/9oACAECAQE/AaTXSU0VmilH0lRlaMphdJYRXCP/xAAUEAEAAAAAAAAAAAAAAAAAAABQ/9oACAEBAAY/AhP/xAAXEAEBAQEAAAAAAAAAAAAAAAAAIRAx/9oACAEBAAE/IYpqKY8oJKKYcIJKKYcJJKKYcJJKKYcJJKKYcP/aAAwDAQACAAMAAAAQwlZ98VNai//EABcRAQEBAQAAAAAAAAAAAAAAABEAARD/2gAIAQMBAT8QFC5goXMwIFlP/8QAFhEBAQEAAAAAAAAAAAAAAAAAEQAQ/9oACAECAQE/EICRMAkTENHv/8QAFhABAQEAAAAAAAAAAAAAAAAAAQAR/9oACAEBAAE/EGran1PmbCVWram1NmbCVTp6j1HmPCTQpai1FmLCRVr6n1PmfCXUram1NmbCVf/Z");
const loud = bytesOf("/9j/2wBDAA4KCw0LCQ4NDA0QDw4RFiQXFhQUFiwgIRokNC43NjMuMjI6QVNGOj1OPjIySGJJTlZYXV5dOEVmbWVabFNbXVn/2wBDAQ8QEBYTFioXFypZOzI7WVlZWVlZWVlZWVlZWVlZWVlZWVlZWVlZWVlZWVlZWVlZWVlZWVlZWVlZWVlZWVlZWVn/wAARCAAwADADASIAAhEBAxEB/8QAFwABAQEBAAAAAAAAAAAAAAAABQADBP/EABgQAQEAAwAAAAAAAAAAAAAAAAABAwQS/8QAFgEBAQEAAAAAAAAAAAAAAAAAAAID/8QAIBEAAQMEAwEBAAAAAAAAAAAAEQASNRNRYpFjgYIEAv/aAAwDAQACEQMRAD8A6hSKkNm/oDd0gOSp5DdklQpFSGzf0Bu6QHJU8huySoUipDZv6A3dIDkqeQ3ZJUKRUhs39AbukByVPIbskoTdxTqs9bFO423ck6rPWyTuM/k+j9BT9XzfoJ0UirSGzf0Bu6qA5KnkN2SVCkVIbN/QG7pAclTyG7JKhSKkNm/oDd0gOSp5DdklQpFSGzf0Bu6QHJU8huySv//Z");
const grey = bytesOf("/9j/2wBDAA4KCw0LCQ4NDA0QDw4RFiQXFhQUFiwgIRokNC43NjMuMjI6QVNGOj1OPjIySGJJTlZYXV5dOEVmbWVabFNbXVn/wAALCAAwADABAREA/8QAFgABAQEAAAAAAAAAAAAAAAAABgQF/8QAHhAAAQQCAwEAAAAAAAAAAAAABAABAiEFEgMTMRH/2gAIAQEAAD8ASY4iOrWr+ciOnqMZQiN2j0yI9nq18YRH61pYGRHRrRjHEvq1q7nJfr9RjKEvdo9Ml+z1bGMJf61pYGS+jWpMcNLVqV3ONLr8RjKDSukemNLs8WxjBpfWpLAxpaNS08cNHVqV3ONHr8RnKDNdI9MZuzxa+MGj9aksDGbRqUuOJbVrV3OS3X6jGUJa7R6ZLdnq2MYS31rSwMltGtF8cRLVrV/ORLr9RjKESu0emRLs9WvjCJfWtLAyJaNa/9k=");
const none = { left: 0, right: 0, top: 0, bottom: 0 };
const middle: Window = { left: 16, top: 16, width: 16, height: 16, spare: none };
const all: Window = { left: 0, top: 0, width: 48, height: 48, spare: none };
const around = { left: 16, right: 16, top: 16, bottom: 16 };

describe("a JPEG", () => {
  it("says how large it is, and where it can be cut", () => {
    expect(headOf(calm)).toEqual({ width: 48, height: 48, colours: 3, across: 16, down: 16 });
    expect(headOf(inPasses)).toEqual(headOf(calm));
    expect(headOf(grey)).toEqual({ width: 48, height: 48, colours: 1, across: 8, down: 8 });
    expect(headOf(cutJpeg(calm, middle) ?? calm)).toEqual({ width: 16, height: 16, colours: 3, across: 16, down: 16 });
  });
  it("keeps nothing of what stood outside", () => {
    const cut = cutJpeg(calm, middle);
    expect(cut?.length).toBeGreaterThan(250);
    expect(cutJpeg(loud, middle)).toEqual(cut);
    // Also where more than the window has to be kept, because it cannot begin there.
    const more = cutJpeg(calm, { ...all, spare: around });
    expect(headOf(more ?? calm)?.width).toBe(48);
    expect(cutJpeg(loud, { ...all, spare: around })).toEqual(more);
    expect(cutJpeg(loud, all)).not.toEqual(cutJpeg(calm, all));
  });
  it("does not change where it is not cut", () => {
    const whole = cutJpeg(calm, all) ?? calm;
    expect(whole.length).toBeLessThan(calm.length + 40);
    expect(cutJpeg(whole, all)).toEqual(whole);
    expect(cutJpeg(whole, middle)).toEqual(cutJpeg(calm, middle));
  });
  it("is the same when it arrives in passes", () => {
    for (const window of [middle, all, { ...all, spare: { left: 3, right: 9, top: 0, bottom: 21 } }]) expect(cutJpeg(inPasses, window)).toEqual(cutJpeg(calm, window));
  });
  it("stays grey", () => {
    const cut = cutJpeg(grey, { left: 8, top: 24, width: 21, height: 11, spare: { ...none, left: 2 } });
    expect(headOf(cut ?? calm)).toEqual({ width: 21, height: 11, colours: 1, across: 8, down: 8 });
  });
  it("is refused when it is cut off, of another kind, or cannot begin there", () => {
    for (let length = 0; length < calm.length - 2; length += 1) expect(cutJpeg(calm.slice(0, length), middle)).toBeUndefined();
    const other = calm.slice();
    other[other.findIndex((byte, at) => byte === 0xff && other[at + 1] === 0xc0) + 1] = 0xc9;
    for (const one of [other, new Uint8Array(png(4, 4).buffer), new Uint8Array()]) expect(headOf(one)).toBeUndefined();
    expect(cutJpeg(calm, { ...middle, left: 8 })).toBeUndefined();
  });
});
