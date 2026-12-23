// Cuts a JPEG without painting it. Its colours are stored in blocks of 8 by 8 points, and those inside the window are
// taken over as they are: nothing gets paler or larger, grey stays grey, and colours for printing stay what they are.
// Only the blocks on the edge are worked out again, so that nothing of what stood outside is left in them.
import type { Window } from "./frame";

export type Head = {
  width: number;
  height: number;
  colours: number;
  /** The blocks of all colours belong together in groups of this many points. A cut can only begin with a group. */
  across: number;
  down: number;
};
/** The signs of a table, and for each length of code which are the first and the last of them. `quick` knows the short ones by heart. */
type Table = { symbols: Uint8Array; first: Int32Array; most: Int32Array; from: Int32Array; quick: Uint16Array };
/** One colour of the picture. */
type Part = {
  id: number;
  h: number;
  v: number;
  steps: number;
  /** The blocks that are kept, and which of the picture is the first of them. */
  across: number;
  down: number;
  left: number;
  top: number;
  blocks: Int16Array;
  /** How many blocks there are when this colour is stored by itself. */
  alone: { across: number; down: number };
  last: number;
};
type Open = { head: Head; parts: Part[]; steps: Map<number, number[]>; adobe?: Uint8Array };

/** Damaged, or of a kind that is not known here. */
class Odd extends Error {}

/** Where the numbers of a block belong, in the order in which they are stored. */
const zigzag = Array.from({ length: 64 }, (_, index) => index).sort((a, b) => {
  const [one, other] = [(a >> 3) + (a & 7), (b >> 3) + (b & 7)];
  return one - other || (one % 2 ? a - b : b - a);
});

const short = 9;
function tableOf(amounts: Uint8Array, symbols: Uint8Array): Table {
  const [first, most, from, quick] = [new Int32Array(17), new Int32Array(17).fill(-1), new Int32Array(17), new Uint16Array(1 << short)];
  for (let length = 1, code = 0, index = 0; length <= 16; length += 1, code <<= 1) {
    first[length] = code;
    from[length] = index;
    if (length <= short) for (let one = 0; one < amounts[length - 1]; one += 1) quick.fill((length << 8) | symbols[index + one], (code + one) << (short - length), (code + one + 1) << (short - length));
    code += amounts[length - 1];
    index += amounts[length - 1];
    if (amounts[length - 1]) most[length] = code - 1;
  }
  return { symbols, first, most, from, quick };
}

/** Reads the blocks inside the window, or only the head of the picture when there is none. */
function open(jpeg: Uint8Array, window?: Window): Open {
  const word = (place: number) => (jpeg[place] << 8) | jpeg[place + 1];
  const steps = new Map<number, number[]>();
  const tables = new Map<number, Table>();
  const found: { head?: Head; parts: Part[]; adobe?: Uint8Array } = { parts: [] };
  const seen = new Set<Part>();
  let [at, restart] = [2, 0];
  let inSteps = false;
  if (word(0) !== 0xffd8) throw new Odd();

  const frame = (from: number) => {
    const [bits, height, width, colours] = [jpeg[from], word(from + 1), word(from + 3), jpeg[from + 5]];
    if (bits !== 8 || !height || !width || ![1, 3, 4].includes(colours) || found.head) throw new Odd();
    const told = Array.from({ length: colours }, (_, index) => {
      const place = from + 6 + index * 3;
      // A single colour is stored block by block, whatever it says about groups.
      return { id: jpeg[place], h: colours === 1 ? 1 : jpeg[place + 1] >> 4, v: colours === 1 ? 1 : jpeg[place + 1] & 15, steps: jpeg[place + 2] };
    });
    const [h, v] = [Math.max(...told.map((one) => one.h)), Math.max(...told.map((one) => one.v))];
    if (told.some((one) => !one.h || !one.v || h % one.h || v % one.v) || told.reduce((sum, one) => sum + one.h * one.v, 0) > 10) throw new Odd();
    found.head = { width, height, colours, across: 8 * h, down: 8 * v };
    if (!window) return;
    // Pictures that arrive in several passes have to be read as a whole.
    const area = inSteps ? { left: 0, top: 0, width, height } : window;
    found.parts = told.map((one) => {
      const [across, down] = [Math.ceil(area.width / (8 * h)) * one.h, Math.ceil(area.height / (8 * v)) * one.v];
      return {
        ...one,
        across,
        down,
        left: (area.left / (8 * h)) * one.h,
        top: (area.top / (8 * v)) * one.v,
        // One more, for the blocks that are not kept.
        blocks: new Int16Array((across * down + 1) * 64),
        alone: { across: Math.ceil(Math.ceil((width * one.h) / h) / 8), down: Math.ceil(Math.ceil((height * one.v) / v) / 8) },
        last: 0,
      };
    });
  };

  const scan = (from: number): void => {
    const { head, parts } = found;
    if (!head || !parts.length) throw new Odd();
    const count = jpeg[from];
    if (!count) throw new Odd();
    const used = Array.from({ length: count }, (_, index) => {
      const part = parts.find(({ id }) => id === jpeg[from + 1 + 2 * index]);
      const which = jpeg[from + 2 + 2 * index];
      if (!part) throw new Odd();
      seen.add(part);
      return { part, dc: tables.get(which >> 4), ac: tables.get(16 | (which & 15)) };
    });
    const [start, end, bits] = jpeg.subarray(from + 1 + 2 * count);
    const [again, shift] = [bits >> 4, bits & 15];
    if (inSteps && (end > 63 || start > end || (start && count > 1))) throw new Odd();

    // The next bits, how many of them there are, and how many of those were only added behind the end.
    let [hold, left, added, rest] = [0, 0, 0, 0];
    const fill = () => {
      while (left <= 16) {
        const byte = at < jpeg.length ? jpeg[at] : 255;
        if (byte < 255 || jpeg[at + 1] === 0) {
          hold = (hold << 8) | byte;
          at += byte < 255 ? 1 : 2;
        } else {
          hold <<= 8;
          added += 8;
          if (added > 24) throw new Odd();
        }
        left += 8;
      }
    };
    const plain = (size: number): number => {
      if (left < size) fill();
      left -= size;
      return (hold >> left) & ((1 << size) - 1);
    };
    const symbol = (table: Table | undefined): number => {
      if (!table) throw new Odd();
      if (left < 16) fill();
      const known = table.quick[(hold >> (left - short)) & ((1 << short) - 1)];
      if (known) {
        left -= known >> 8;
        return known & 255;
      }
      for (let length = short + 1; length <= 16; length += 1) {
        const code = (hold >> (left - length)) & ((1 << length) - 1);
        if (code > table.most[length]) continue;
        left -= length;
        return table.symbols[table.from[length] + code - table.first[length]];
      }
      throw new Odd();
    };
    const signed = (size: number): number => {
      const value = plain(size);
      return size && value < 1 << (size - 1) ? value - (1 << size) + 1 : value;
    };

    type One = (typeof used)[number];
    const whole = ({ part, dc, ac }: One, o: number) => {
      const { blocks } = part;
      part.last += signed(symbol(dc));
      blocks[o] = part.last;
      for (let k = 1; k < 64; k += 1) {
        const told = symbol(ac);
        const [skip, size] = [told >> 4, told & 15];
        if (!size && skip < 15) break;
        k += skip;
        if (k > 63) throw new Odd();
        if (size) blocks[o + k] = signed(size);
      }
    };
    const firstLevel = ({ part, dc }: One, o: number) => {
      part.last += signed(symbol(dc));
      part.blocks[o] = part.last * (1 << shift);
    };
    const nextLevel = ({ part }: One, o: number) => {
      if (plain(1)) part.blocks[o] |= 1 << shift;
    };
    const firstWaves = ({ part: { blocks }, ac }: One, o: number) => {
      if (rest) {
        rest -= 1;
        return;
      }
      for (let k = start; k <= end; k += 1) {
        const told = symbol(ac);
        const [skip, size] = [told >> 4, told & 15];
        if (!size && skip < 15) {
          rest = (1 << skip) + plain(skip) - 1;
          break;
        }
        k += skip;
        if (k > 63) throw new Odd();
        if (size) blocks[o + k] = signed(size) * (1 << shift);
      }
    };
    const nextWaves = ({ part: { blocks }, ac }: One, o: number) => {
      const one = 1 << shift;
      const sharpen = (place: number) => {
        if (plain(1) && !(blocks[place] & one)) blocks[place] += blocks[place] > 0 ? one : -one;
      };
      let k = start;
      for (; !rest && k <= end; k += 1) {
        const told = symbol(ac);
        let skip = told >> 4;
        let value = 0;
        if (told & 15) value = plain(1) ? one : -one;
        else if (skip < 15) {
          rest = (1 << skip) + plain(skip);
          break;
        }
        // Past the numbers that are known already, each of them a little sharper, to the place of the new one.
        for (; k <= end; k += 1) {
          if (blocks[o + k]) sharpen(o + k);
          else if (skip) skip -= 1;
          else {
            blocks[o + k] = value;
            break;
          }
        }
      }
      if (!rest) return;
      for (; k <= end; k += 1) if (blocks[o + k]) sharpen(o + k);
      rest -= 1;
    };
    const visit = !inSteps ? whole : start ? (again ? nextWaves : firstWaves) : again ? nextLevel : firstLevel;

    const finish = () => {
      if (added > left) throw new Odd();
      [hold, left, added] = [0, 0, 0];
    };
    for (const { part } of used) part.last = 0;
    let done = 0;
    const pause = () => {
      if (restart && done && done % restart === 0) {
        finish();
        while (jpeg[at] === 0xff && jpeg[at + 1] === 0xff) at += 1;
        if (jpeg[at] !== 0xff || (jpeg[at + 1] & 0xf8) !== 0xd0) throw new Odd();
        at += 2;
        rest = 0;
        for (const { part } of used) part.last = 0;
      }
      done += 1;
    };
    const place = ({ left: x, top: y, across, down }: Part, row: number, column: number) => (row < y || column < x || row >= y + down || column >= x + across ? across * down : (row - y) * across + column - x) * 64;
    if (count === 1) {
      const [one] = used;
      for (let row = 0; row < one.part.alone.down; row += 1)
        for (let column = 0; column < one.part.alone.across; column += 1) {
          pause();
          visit(one, place(one.part, row, column));
        }
      return finish();
    }
    const [groups, lines] = [Math.ceil(head.width / head.across), Math.ceil(head.height / head.down)];
    for (let line = 0; line < lines; line += 1)
      for (let group = 0; group < groups; group += 1) {
        pause();
        for (const one of used) for (let y = 0; y < one.part.v; y += 1) for (let x = 0; x < one.part.h; x += 1) visit(one, place(one.part, line * one.part.v + y, group * one.part.h + x));
      }
    finish();
  };

  for (;;) {
    while (at < jpeg.length && jpeg[at] !== 0xff) at += 1;
    while (jpeg[at] === 0xff) at += 1;
    const mark = jpeg[at];
    at += 1;
    // Without its end a picture in passes may lack some of them.
    if (mark === undefined && inSteps) throw new Odd();
    if (mark === undefined || mark === 0xd9) break;
    if (mark < 2 || (mark >= 0xd0 && mark <= 0xd7)) continue;
    const [from, to] = [at + 2, at + word(at)];
    if (to < from || to > jpeg.length) throw new Odd();
    at = to;
    if (mark === 0xdb) {
      // Steps that change on the way would need a second set of them.
      if (seen.size) throw new Odd();
      for (let place = from; place < to; ) {
        const [wide, id] = [jpeg[place] >> 4, jpeg[place] & 15];
        steps.set(id, Array.from({ length: 64 }, (_, k) => (wide ? word(place + 1 + 2 * k) : jpeg[place + 1 + k])));
        place += wide ? 129 : 65;
      }
    } else if (mark === 0xc4) {
      for (let place = from; place < to; ) {
        const amounts = jpeg.slice(place + 1, place + 17);
        const symbols = jpeg.slice(place + 17, place + 17 + amounts.reduce((sum, one) => sum + one, 0));
        tables.set(jpeg[place], tableOf(amounts, symbols));
        place += 17 + symbols.length;
      }
    } else if (mark === 0xdd) restart = word(from);
    else if (mark === 0xee && String.fromCharCode(...jpeg.subarray(from, from + 5)) === "Adobe") found.adobe = jpeg.slice(from - 4, to);
    else if (mark >= 0xc0 && mark <= 0xc2) {
      inSteps = mark === 0xc2;
      frame(from);
      if (!window) break;
    } else if (mark > 0xc2 && mark <= 0xcf && mark !== 0xcc) throw new Odd();
    else if (mark === 0xda) scan(from);
  }
  if (!found.head || (window && seen.size < found.head.colours)) throw new Odd();
  return { ...found, head: found.head, steps };
}

/** What a JPEG says about itself. Undefined when it is damaged, or of a kind that cannot be cut here. */
export function headOf(jpeg: Uint8Array): Head | undefined {
  try {
    return open(jpeg).head;
  } catch (error) {
    if (error instanceof Odd) return undefined;
    throw error;
  }
}

const wave = Float64Array.from({ length: 64 }, (_, index) => (index >> 3 ? 0.5 : Math.SQRT1_2 / 2) * Math.cos(((2 * (index & 7) + 1) * (index >> 3) * Math.PI) / 16));
/** Makes points of waves, or waves of points: first along the rows, then along the columns. */
function turned(block: Float64Array, waves: boolean): Float64Array {
  let from = block;
  for (let pass = 0; pass < 2; pass += 1) {
    const next = new Float64Array(64);
    for (let row = 0; row < 8; row += 1)
      for (let to = 0; to < 8; to += 1) {
        let sum = 0;
        for (let one = 0; one < 8; one += 1) sum += from[row * 8 + one] * (waves ? wave[one * 8 + to] : wave[to * 8 + one]);
        next[to * 8 + row] = sum;
      }
    from = next;
  }
  return from;
}
/** Gives the points of a block that lie outside the colour of the nearest one inside. */
function clean(blocks: Int16Array, o: number, steps: readonly number[], left: number, right: number, top: number, bottom: number): void {
  const waves = new Float64Array(64);
  for (let k = 0; k < 64; k += 1) waves[zigzag[k]] = blocks[o + k] * steps[k];
  const points = turned(waves, true);
  const near = (value: number, low: number, high: number) => Math.min(high - 1, Math.max(low, value));
  const next = turned(points.map((_, index) => points[near(index >> 3, top, bottom) * 8 + near(index & 7, left, right)]), false);
  for (let k = 0; k < 64; k += 1) blocks[o + k] = Math.round(next[zigzag[k]] / steps[k]);
}

/** Lengths of codes for signs that come so often: short ones for the common signs, none longer than 16. */
function codesFor(counts: readonly number[]): { amounts: number[]; symbols: number[] } {
  // One more sign that never comes gets the code of ones only, which is not allowed.
  const weight = [...counts, 1];
  const length = new Array<number>(257).fill(0);
  const next = new Array<number>(257).fill(-1);
  for (;;) {
    let [least, second] = [-1, -1];
    for (let one = 0; one <= 256; one += 1) {
      if (!weight[one]) continue;
      if (least < 0 || weight[one] <= weight[least]) [least, second] = [one, least];
      else if (second < 0 || weight[one] <= weight[second]) second = one;
    }
    if (second < 0) break;
    weight[least] += weight[second];
    weight[second] = 0;
    let end = least;
    for (length[end] += 1; next[end] >= 0; length[end] += 1) end = next[end];
    next[end] = second;
    for (let one = second; one >= 0; one = next[one]) length[one] += 1;
  }
  const amounts = new Array<number>(80).fill(0);
  for (const one of length) if (one) amounts[one] += 1;
  for (let long = 79; long > 16; long -= 1) {
    while (amounts[long] > 0) {
      let short = long - 2;
      while (!amounts[short]) short -= 1;
      amounts[long] -= 2;
      amounts[long - 1] += 1;
      amounts[short + 1] += 2;
      amounts[short] -= 1;
    }
  }
  let last = 16;
  while (!amounts[last]) last -= 1;
  amounts[last] -= 1;
  const symbols = counts.flatMap((count, symbol) => (count ? [symbol] : [])).sort((a, b) => length[a] - length[b] || a - b);
  return { amounts: amounts.slice(1, 17), symbols };
}

/** The window of a JPEG as a JPEG. It has to begin with a group of blocks. Undefined when it cannot be cut like this. */
export function cutJpeg(jpeg: Uint8Array, window: Window): Uint8Array | undefined {
  try {
    const { head, parts, steps, adobe } = open(jpeg, window);
    if (window.left % head.across || window.top % head.down) return undefined;
    const { width, height, spare } = window;
    const [groups, lines] = [Math.ceil(width / head.across), Math.ceil(height / head.down)];
    const cut = parts.map(({ h, v, id, steps: which, across: all, left, top, blocks: from }) => {
      const table = steps.get(which);
      if (!table) throw new Odd();
      const [across, down] = [groups * h, lines * v];
      const blocks = new Int16Array(across * down * 64);
      const [x, y] = [(window.left / head.across) * h - left, (window.top / head.down) * v - top];
      for (let row = 0; row < down; row += 1) blocks.set(from.subarray(((y + row) * all + x) * 64, ((y + row) * all + x + across) * 64), row * across * 64);
      // The points inside, counted in this colour, which may have fewer than the picture.
      const [thin, flat] = [head.across / 8 / h, head.down / 8 / v];
      const [west, east, north, south] = [Math.floor(spare.left / thin), Math.ceil((width - spare.right) / thin), Math.floor(spare.top / flat), Math.ceil((height - spare.bottom) / flat)];
      const [firstColumn, lastColumn, firstRow, lastRow] = [west >> 3, (east - 1) >> 3, north >> 3, (south - 1) >> 3];
      for (let row = firstRow; row <= lastRow; row += 1)
        for (let column = firstColumn; column <= lastColumn; column += 1) {
          const [l, r, t, b] = [Math.max(0, west - column * 8), Math.min(8, east - column * 8), Math.max(0, north - row * 8), Math.min(8, south - row * 8)];
          if (l > 0 || r < 8 || t > 0 || b < 8) clean(blocks, (row * across + column) * 64, table, l, r, t, b);
        }
      for (let row = 0; row < down; row += 1)
        for (let column = 0; column < across; column += 1) {
          if (row >= firstRow && row <= lastRow && column >= firstColumn && column <= lastColumn) continue;
          const o = (row * across + column) * 64;
          blocks.fill(0, o, o + 64);
          blocks[o] = blocks[(Math.min(lastRow, Math.max(firstRow, row)) * across + Math.min(lastColumn, Math.max(firstColumn, column))) * 64];
        }
      return { h, v, id, which, table, across, blocks };
    });

    // Every sign with the bits that follow it, as one number. They are counted first: common ones get the shortest codes.
    let signs = new Int32Array(1 << 16);
    let amount = 0;
    const counts = new Array<number>(1024).fill(0);
    const say = (table: number, symbol: number, value: number) => {
      if (amount === signs.length) {
        const more = new Int32Array(amount * 2);
        more.set(signs);
        signs = more;
      }
      signs[amount] = (table << 24) | (symbol << 16) | (value < 0 ? value + (1 << (symbol & 15)) - 1 : value);
      counts[(table << 8) | symbol] += 1;
      amount += 1;
    };
    const sizeOf = (value: number) => 32 - Math.clz32(value < 0 ? -value : value);
    const groupOf = (index: number) => (index === 1 || index === 2 ? 1 : 0);
    const last = cut.map(() => 0);
    const add64 = (blocks: Int16Array, o: number, index: number) => {
      const table = groupOf(index);
      const change = blocks[o] - last[index];
      last[index] = blocks[o];
      say(table, sizeOf(change), change);
      let zeros = 0;
      for (let k = 1; k < 64; k += 1) {
        const value = blocks[o + k];
        if (!value) {
          zeros += 1;
          continue;
        }
        for (; zeros > 15; zeros -= 16) say(table + 2, 0xf0, 0);
        say(table + 2, (zeros << 4) | sizeOf(value), value);
        zeros = 0;
      }
      if (zeros) say(table + 2, 0, 0);
    };
    for (let line = 0; line < lines; line += 1)
      for (let group = 0; group < groups; group += 1)
        for (let index = 0; index < cut.length; index += 1) {
          const { h, v, across, blocks } = cut[index];
          for (let y = 0; y < v; y += 1) for (let x = 0; x < h; x += 1) add64(blocks, ((line * v + y) * across + group * h + x) * 64, index);
        }
    const told = [0, 1, 2, 3].map((table) => counts.slice(table * 256, table * 256 + 256)).map((some) => (some.some(Boolean) ? codesFor(some) : undefined));
    const [codes, lengths] = [new Uint16Array(1024), new Uint8Array(1024)];
    for (const [table, one] of told.entries()) {
      let [code, index] = [0, 0];
      for (const [step, many] of (one?.amounts ?? []).entries()) {
        for (let n = 0; n < many; n += 1, code += 1, index += 1) {
          const sign = (table << 8) | (one?.symbols[index] ?? 0);
          codes[sign] = code;
          lengths[sign] = step + 1;
        }
        code <<= 1;
      }
    }

    const front: number[] = [0xff, 0xd8, ...(adobe ?? [])];
    const add = (mark: number, body: number[]) => front.push(0xff, mark, (body.length + 2) >> 8, (body.length + 2) & 255, ...body);
    const two = (value: number) => [value >> 8, value & 255];
    let large = false;
    for (const which of new Set(cut.map((one) => one.which))) {
      const table = steps.get(which) ?? [];
      const wide = table.some((one) => one > 255);
      large ||= wide;
      add(0xdb, [(wide ? 16 : 0) | which, ...table.flatMap((one) => (wide ? two(one) : [one]))]);
    }
    add(large ? 0xc1 : 0xc0, [8, ...two(height), ...two(width), cut.length, ...cut.flatMap(({ id, h, v, which }) => [id, (h << 4) | v, which])]);
    for (const [index, one] of told.entries()) if (one) add(0xc4, [((index >> 1) << 4) | (index & 1), ...one.amounts, ...one.symbols]);
    add(0xda, [cut.length, ...cut.flatMap(({ id }, index) => [id, groupOf(index) * 17]), 0, 63, 0]);

    let bytes = new Uint8Array(Math.max(4096, jpeg.length));
    bytes.set(front);
    let [size, hold, held] = [front.length, 0, 0];
    const put = (value: number, length: number) => {
      hold = (hold << length) | value;
      held += length;
      while (held >= 8) {
        held -= 8;
        const byte = (hold >> held) & 255;
        if (size + 4 > bytes.length) {
          const more = new Uint8Array(bytes.length * 2);
          more.set(bytes);
          bytes = more;
        }
        bytes[size] = byte;
        size += 1;
        // A byte of ones is a mark, unless a zero follows it.
        if (byte === 255) size += 1;
      }
      hold &= (1 << held) - 1;
    };
    for (let one = 0; one < amount; one += 1) {
      const sign = signs[one] >>> 16;
      put(codes[sign], lengths[sign]);
      if (sign & 15) put(signs[one] & 0xffff, sign & 15);
    }
    if (held) put((1 << (8 - held)) - 1, 8 - held);
    const all = bytes.slice(0, size + 2);
    all.set([0xff, 0xd9], size);
    return all;
  } catch (error) {
    // Too large for the memory of this device: the page can still be painted.
    if (error instanceof Odd || error instanceof RangeError) return undefined;
    throw error;
  }
}
