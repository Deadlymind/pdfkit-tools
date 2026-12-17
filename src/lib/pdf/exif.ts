/**
 * Reads the EXIF orientation tag (0x0112) from a JPEG. Returns 1 (normal) when
 * absent or unreadable. Only the value is needed, so this is a minimal parser.
 */
export function readJpegOrientation(bytes: Uint8Array): number {
  try {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    if (view.getUint16(0) !== 0xffd8) return 1;
    let offset = 2;
    while (offset + 4 <= view.byteLength) {
      const marker = view.getUint16(offset);
      if ((marker & 0xff00) !== 0xff00) return 1;
      const size = view.getUint16(offset + 2);
      if (marker === 0xffe1 && offset + 10 <= view.byteLength) {
        // "Exif\0\0"
        if (view.getUint32(offset + 4) !== 0x45786966 || view.getUint16(offset + 8) !== 0) {
          offset += 2 + size;
          continue;
        }
        const tiff = offset + 10;
        const little = view.getUint16(tiff) === 0x4949;
        const ifd0 = tiff + view.getUint32(tiff + 4, little);
        if (ifd0 + 2 > view.byteLength) return 1;
        const entries = view.getUint16(ifd0, little);
        for (let i = 0; i < entries; i++) {
          const entry = ifd0 + 2 + i * 12;
          if (entry + 12 > view.byteLength) return 1;
          if (view.getUint16(entry, little) === 0x0112) {
            const value = view.getUint16(entry + 8, little);
            return value >= 1 && value <= 8 ? value : 1;
          }
        }
        return 1;
      }
      if (marker === 0xffda) return 1; // start of scan: no more metadata
      offset += 2 + size;
    }
  } catch {
    // Malformed EXIF data — treat as unrotated.
  }
  return 1;
}

/**
 * Maps an EXIF orientation to a clockwise display rotation. Mirrored variants
 * (2, 4, 5, 7) are rare in practice and are approximated by their rotation.
 */
export function orientationToRotation(orientation: number): 0 | 90 | 180 | 270 {
  switch (orientation) {
    case 3:
    case 4:
      return 180;
    case 5:
    case 6:
      return 90;
    case 7:
    case 8:
      return 270;
    default:
      return 0;
  }
}
