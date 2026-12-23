/** Reads "12,5" as well as "12.5", and the digits of any script. */
export function numberIn(text: string): number {
  const plain = text
    .replace(/\p{Nd}/gu, (digit) => {
      const code = digit.codePointAt(0) ?? 48;
      let zero = code;
      while (zero > code - 9 && /\p{Nd}/u.test(String.fromCodePoint(zero - 1))) zero -= 1;
      return String(Math.min(9, code - zero));
    })
    .replace(/[٫,]/g, ".")
    .replace(/[−–]/g, "-")
    .replace(/[^\d.-]/g, "");
  return plain ? Number.parseFloat(plain) : Number.NaN;
}
