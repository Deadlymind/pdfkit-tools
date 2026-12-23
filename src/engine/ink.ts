// Where a page has something on it, seen on a small picture of it. That finds the white margins of any page,
// whatever it is made of: words, drawings or a scan.

/** Shares of the width and the height, from the upper left corner. */
export type Shares = { left: number; top: number; right: number; bottom: number };

/** Undefined for an empty page. The pixels are red, green, blue and one more, row by row. */
export function inkOf(pixels: ArrayLike<number>, width: number, height: number): Shares | undefined {
  // The paper has the colour that most of the edge has: scans are never quite white.
  const seen = new Map<number, number>();
  const at = (x: number, y: number) => (y * width + x) * 4;
  const count = (x: number, y: number) => {
    const from = at(x, y);
    const colour = ((pixels[from] >> 4) << 8) | ((pixels[from + 1] >> 4) << 4) | (pixels[from + 2] >> 4);
    seen.set(colour, (seen.get(colour) ?? 0) + 1);
  };
  for (let x = 0; x < width; x += 1) for (const y of [0, height - 1]) count(x, y);
  for (let y = 0; y < height; y += 1) for (const x of [0, width - 1]) count(x, y);
  const [paper] = [...seen].sort((a, b) => b[1] - a[1])[0] ?? [0xfff];
  const [red, green, blue] = [paper >> 8, (paper >> 4) & 15, paper & 15].map((part) => part * 17);

  const ink = new Uint8Array(width * height);
  for (let index = 0; index < ink.length; index += 1) {
    const from = index * 4;
    if (Math.abs(pixels[from] - red) + Math.abs(pixels[from + 1] - green) + Math.abs(pixels[from + 2] - blue) > 60) ink[index] = 1;
  }
  let [left, top, right, bottom] = [width, height, 0, 0];
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (!ink[y * width + x]) continue;
      // A single dot is dust on the glass.
      let near = 0;
      for (let b = Math.max(0, y - 1); b <= Math.min(height - 1, y + 1); b += 1) for (let a = Math.max(0, x - 1); a <= Math.min(width - 1, x + 1); a += 1) near += ink[b * width + a];
      if (near < 2) continue;
      if (x < left) left = x;
      if (x + 1 > right) right = x + 1;
      if (y < top) top = y;
      if (y + 1 > bottom) bottom = y + 1;
    }
  }
  return right > left ? { left: left / width, top: top / height, right: right / width, bottom: bottom / height } : undefined;
}

/** One frame that holds the ink of all these pages. */
export function together(all: readonly (Shares | undefined)[]): Shares | undefined {
  const found = all.filter((one) => one !== undefined);
  return found.length ? { left: Math.min(...found.map((one) => one.left)), top: Math.min(...found.map((one) => one.top)), right: Math.max(...found.map((one) => one.right)), bottom: Math.max(...found.map((one) => one.bottom)) } : undefined;
}
