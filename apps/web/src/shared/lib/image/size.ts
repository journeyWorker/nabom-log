/**
 * How big a picked photo is, read from its first bytes, before anything is decoded: a JPEG's frame header and the
 * rotation its Exif says, a PNG's header. It is asked so that a photo of a hundred million pixels is decoded straight to
 * the size it is sent at (`createImageBitmap` with a size) and never as a picture of a gigabyte of pixels that a phone
 * cannot hold. A file whose header is not read is `undefined`, and is decoded whole as it was before.
 */

/** A picture as a person sees it: its width and height after the photo is turned by its rotation. */
export interface SeenSize {
  readonly width: number;
  readonly height: number;
}

/** How many bytes of a file are enough to find the frame header of a JPEG (the Exif and the colour profile come first). */
export const HEADER_BYTES = 512 * 1024;

const word = (bytes: Uint8Array, at: number): number =>
  ((bytes[at] ?? 0) << 8) | (bytes[at + 1] ?? 0);

/** The rotation of Exif (1 to 8) from the TIFF block of an APP1 segment, `1` (upright) when there is none. */
const orientationOf = (bytes: Uint8Array, from: number, end: number): number => {
  // "Exif\0\0" and then the TIFF block
  const tiff = from + 6;
  const little = bytes[tiff] === 0x49;
  const short = (at: number): number =>
    little ? (bytes[at] ?? 0) | ((bytes[at + 1] ?? 0) << 8) : word(bytes, at);
  const long = (at: number): number =>
    little ? short(at) | (short(at + 2) << 16) : (short(at) << 16) | short(at + 2);
  if (tiff + 8 > end) return 1;
  const entries = tiff + long(tiff + 4);
  if (entries + 2 > end) return 1;
  const count = short(entries);
  for (let index = 0; index < count; index += 1) {
    const entry = entries + 2 + index * 12;
    if (entry + 12 > end) break;
    if (short(entry) === 0x0112) {
      const value = short(entry + 8);
      return value >= 1 && value <= 8 ? value : 1;
    }
  }
  return 1;
};

const swapped = (orientation: number): boolean => orientation >= 5 && orientation <= 8;

/** The size of a JPEG as it is seen (turned by its Exif rotation), or `undefined` when its frame header is not in `bytes`. */
const jpegSize = (bytes: Uint8Array): SeenSize | undefined => {
  let at = 2;
  let orientation = 1;
  while (at + 4 <= bytes.length) {
    if (bytes[at] !== 0xff) return undefined;
    const marker = bytes[at + 1] ?? 0;
    if (marker === 0xff) {
      at += 1;
      continue;
    }
    const length = word(bytes, at + 2);
    if (marker === 0xe1 && bytes[at + 4] === 0x45 && bytes[at + 5] === 0x78)
      orientation = orientationOf(bytes, at + 4, Math.min(bytes.length, at + 2 + length));
    // a frame header: every start of frame but the tables (C4), the arithmetic and the lossless markers (C8, CC)
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      const height = word(bytes, at + 5);
      const width = word(bytes, at + 7);
      if (width === 0 || height === 0) return undefined;
      return swapped(orientation) ? { width: height, height: width } : { width, height };
    }
    if (marker === 0xda || length < 2) return undefined;
    at += 2 + length;
  }
  return undefined;
};

const pngSize = (bytes: Uint8Array): SeenSize | undefined => {
  if (bytes.length < 24) return undefined;
  const long = (at: number): number =>
    (((bytes[at] ?? 0) << 24) |
      ((bytes[at + 1] ?? 0) << 16) |
      ((bytes[at + 2] ?? 0) << 8) |
      (bytes[at + 3] ?? 0)) >>>
    0;
  const width = long(16);
  const height = long(20);
  return width === 0 || height === 0 ? undefined : { width, height };
};

/** The size a picture is seen at, from the start of its file; `undefined` when the file is not a JPEG or a PNG that is read this way. */
export const seenSizeOf = (bytes: Uint8Array): SeenSize | undefined => {
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return jpegSize(bytes);
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47)
    return pngSize(bytes);
  return undefined;
};

/** The size a picked file is seen at, reading no more than its first bytes. */
export const seenSizeOfFile = async (file: Blob): Promise<SeenSize | undefined> => {
  try {
    return seenSizeOf(new Uint8Array(await file.slice(0, HEADER_BYTES).arrayBuffer()));
  } catch {
    // failure-policy: a file whose start cannot be read has no size to decode to: it is decoded whole, and what cannot be decoded says so there
    return undefined;
  }
};
