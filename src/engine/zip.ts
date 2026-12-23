// Several files in one ZIP. PDFs and pictures are packed already, so they only need to be put one after the other.

const table = Uint32Array.from({ length: 256 }, (_, index) => {
  let value = index;
  for (let bit = 0; bit < 8; bit += 1) value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
  return value >>> 0;
});
export function crc(bytes: Uint8Array): number {
  let value = 0xffffffff;
  for (const byte of bytes) value = table[(value ^ byte) & 255] ^ (value >>> 8);
  return (value ^ 0xffffffff) >>> 0;
}

/** Two files must not have the same name, also not on computers that take "A" and "a" for the same. */
export function ownNames(names: readonly string[]): string[] {
  const taken = new Set<string>();
  return names.map((name) => {
    const dot = name.lastIndexOf(".");
    const [stem, ending] = dot > 0 ? [name.slice(0, dot), name.slice(dot)] : [name, ""];
    let own = name;
    for (let number = 2; taken.has(own.toLowerCase()); number += 1) own = `${stem}_${number}${ending}`;
    taken.add(own.toLowerCase());
    return own;
  });
}

export type Item = { name: string; bytes: Uint8Array<ArrayBuffer> };

export function zip(items: readonly Item[], date = new Date()): Blob {
  const names = ownNames(items.map(({ name }) => name));
  const time = (date.getHours() << 11) | (date.getMinutes() << 5) | (date.getSeconds() >> 1);
  const day = ((Math.max(1980, date.getFullYear()) - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate();
  const parts: Uint8Array<ArrayBuffer>[] = [];
  const list: Uint8Array<ArrayBuffer>[] = [];
  let at = 0;
  items.forEach(({ bytes }, index) => {
    const name = new TextEncoder().encode(names[index]);
    const head = new Uint8Array(30 + name.length);
    const view = new DataView(head.buffer);
    view.setUint32(0, 0x04034b50, true);
    view.setUint16(4, 20, true);
    // The name is written in UTF-8.
    view.setUint16(6, 0x0800, true);
    view.setUint16(10, time, true);
    view.setUint16(12, day, true);
    view.setUint32(14, crc(bytes), true);
    view.setUint32(18, bytes.length, true);
    view.setUint32(22, bytes.length, true);
    view.setUint16(26, name.length, true);
    head.set(name, 30);
    const entry = new Uint8Array(46 + name.length);
    const note = new DataView(entry.buffer);
    note.setUint32(0, 0x02014b50, true);
    note.setUint16(4, 20, true);
    entry.set(head.subarray(4, 30), 6);
    note.setUint32(42, at, true);
    entry.set(name, 46);
    parts.push(head, bytes);
    list.push(entry);
    at += head.length + bytes.length;
  });
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, items.length, true);
  end.setUint16(10, items.length, true);
  end.setUint32(12, list.reduce((sum, { length }) => sum + length, 0), true);
  end.setUint32(16, at, true);
  return new Blob([...parts, ...list, end.buffer], { type: "application/zip" });
}
