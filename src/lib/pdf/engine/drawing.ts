// The drawing instructions of a page: "move there, take that typeface, write this". They are read one by one, each
// with the bytes it was written with, so that what does not change can be passed on untouched.

export type Token = number | string | { name: string } | Uint8Array | Token[] | Map<string, Token>;
/** Strings are words such as true and null; names have a dash in front of them in the file: /Name. */
export type Step = { op: string; args: Token[]; from: number; to: number; /** Data of a picture inside the instructions. */ data?: Uint8Array };

const white = (byte: number) => byte === 32 || byte === 10 || byte === 13 || byte === 9 || byte === 12 || byte === 0;
const marks = new Set([...("()<>[]{}/%")].map((one) => one.charCodeAt(0)));
const plain = (byte: number) => !white(byte) && !marks.has(byte);
const digit = (byte: number) => (byte >= 48 && byte <= 57 ? byte - 48 : byte >= 65 && byte <= 70 ? byte - 55 : byte >= 97 && byte <= 102 ? byte - 87 : -1);
const escapes: Record<number, number> = { 110: 10, 114: 13, 116: 9, 98: 8, 102: 12 };

export const isName = (token: Token | undefined): token is { name: string } => typeof token === "object" && "name" in token;
export const numbersIn = (tokens: readonly Token[]): number[] => tokens.filter((token) => typeof token === "number");

/** Every name in a drawing. Quick, because it looks at nothing else. */
export function namesIn(bytes: Uint8Array): Set<string> {
  const found = new Set<string>();
  for (let at = bytes.indexOf(47); at >= 0; at = bytes.indexOf(47, at)) {
    const from = at + 1;
    at = from;
    while (at < bytes.length && plain(bytes[at])) at += 1;
    found.add(String.fromCharCode(...bytes.subarray(from, Math.min(at, from + 200))));
  }
  return found;
}

export function* steps(bytes: Uint8Array): Generator<Step> {
  let at = 0;
  const end = bytes.length;

  const skip = () => {
    while (at < end) {
      if (white(bytes[at])) at += 1;
      else if (bytes[at] === 37) while (at < end && bytes[at] !== 10 && bytes[at] !== 13) at += 1;
      else return;
    }
  };
  const word = () => {
    const from = at;
    while (at < end && plain(bytes[at])) at += 1;
    return String.fromCharCode(...bytes.subarray(from, Math.min(at, from + 200)));
  };
  const name = () => {
    at += 1;
    return { name: word().replace(/#([\da-f]{2})/gi, (_, code: string) => String.fromCharCode(Number.parseInt(code, 16))) };
  };
  const text = () => {
    const out: number[] = [];
    at += 1;
    for (let depth = 1; at < end; at += 1) {
      const byte = bytes[at];
      if (byte === 92) {
        at += 1;
        const next = bytes[at];
        if (next >= 48 && next <= 55) {
          let value = next - 48;
          for (let more = 0; more < 2 && bytes[at + 1] >= 48 && bytes[at + 1] <= 55; more += 1) value = value * 8 + bytes[(at += 1)] - 48;
          out.push(value & 255);
        } else if (next === 13 || next === 10) {
          if (next === 13 && bytes[at + 1] === 10) at += 1;
        } else if (next !== undefined) out.push(escapes[next] ?? next);
        continue;
      }
      if (byte === 40) depth += 1;
      else if (byte === 41) {
        depth -= 1;
        if (!depth) {
          at += 1;
          break;
        }
      }
      out.push(byte);
    }
    return Uint8Array.from(out);
  };
  const hex = () => {
    const out: number[] = [];
    let half = -1;
    for (at += 1; at < end && bytes[at] !== 62; at += 1) {
      const value = digit(bytes[at]);
      if (value < 0) continue;
      if (half < 0) half = value;
      else {
        out.push(half * 16 + value);
        half = -1;
      }
    }
    at += 1;
    if (half >= 0) out.push(half * 16);
    return Uint8Array.from(out);
  };
  /** One operand, or an operator as a word in an object of its own. */
  const token = (): Token | { op: string } | undefined => {
    skip();
    if (at >= end) return undefined;
    const byte = bytes[at];
    if (byte === 47) return name();
    if (byte === 40) return text();
    if (byte === 60 && bytes[at + 1] !== 60) return hex();
    if (byte === 60) {
      at += 2;
      const dict = new Map<string, Token>();
      for (;;) {
        skip();
        if (at >= end) return dict;
        if (bytes[at] === 62) {
          at += bytes[at + 1] === 62 ? 2 : 1;
          return dict;
        }
        const own = token();
        const value = token();
        if (isName(own as Token) && value !== undefined) dict.set((own as { name: string }).name, "op" in Object(value) ? "" : (value as Token));
      }
    }
    if (byte === 91) {
      at += 1;
      const list: Token[] = [];
      for (;;) {
        skip();
        if (at >= end) return list;
        if (bytes[at] === 93) {
          at += 1;
          return list;
        }
        const one = token();
        if (one !== undefined && !("op" in Object(one))) list.push(one as Token);
      }
    }
    if (marks.has(byte)) {
      at += 1;
      return token();
    }
    const found = word();
    if (/^[+-]*\d*\.?\d*(-\d*)?$/.test(found) && /\d/.test(found)) return Number.parseFloat(found.replace(/^[+-]*(?=[+-])/, "")) || 0;
    if (found === "true" || found === "false" || found === "null") return found;
    return { op: found };
  };

  let args: Token[] = [];
  skip();
  let from = at;
  for (;;) {
    const one = token();
    if (one === undefined) return;
    if (typeof one === "object" && "op" in one) {
      const step: Step = { op: one.op, args, from, to: at };
      if (step.op === "ID" && args.length) {
        // The data starts after one blank. It ends at a lonely "EI" that is followed by something readable.
        const start = at + 1;
        let stop = start;
        for (; stop < end; stop += 1) {
          if (bytes[stop] !== 69 || bytes[stop + 1] !== 73 || !white(bytes[stop - 1]) || (stop + 2 < end && !white(bytes[stop + 2]))) continue;
          if (bytes.subarray(stop + 2, stop + 12).every((byte) => white(byte) || (byte > 31 && byte < 127))) break;
        }
        step.op = "BI";
        step.data = bytes.subarray(start, Math.max(start, stop - 1));
        at = Math.min(end, stop + 2);
        step.to = at;
      }
      // BI only opens the list of what the picture is like.
      if (step.op !== "BI" || step.data) yield step;
      else {
        args = [];
        continue;
      }
      args = [];
      skip();
      from = at;
    } else args.push(one as Token);
  }
}

const letters = new TextEncoder();
/** Collects instructions, old ones as they were and new ones as text. */
export class Pen {
  private readonly parts: Uint8Array[] = [];
  private size = 0;
  constructor(private readonly bytes: Uint8Array) {}
  private add(part: Uint8Array) {
    this.parts.push(part, Uint8Array.of(10));
    this.size += part.length + 1;
  }
  copy({ from, to }: Step): void {
    this.add(this.bytes.subarray(from, to));
  }
  write(text: string): void {
    this.add(letters.encode(text));
  }
  finish(): Uint8Array {
    const whole = new Uint8Array(this.size);
    let at = 0;
    for (const part of this.parts) {
      whole.set(part, at);
      at += part.length;
    }
    return whole;
  }
}
export const hexOf = (bytes: ArrayLike<number>): string => `<${Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("")}>`;
export const short = (value: number): string => String(Math.round(value * 1e5) / 1e5);
export const nameText = (name: string): string => `/${name.replace(/[^!-~]|[#()<>[\]{}/%]/g, (one) => `#${one.charCodeAt(0).toString(16).padStart(2, "0")}`)}`;
