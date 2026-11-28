/** The most a photo that is uploaded may weigh: the device's re-encoded 2048 px photo is far under it (ADR 0010 decision 2). */
export const PHOTO_MAX_BYTES = 3 * 1024 * 1024;
/** The thumbnail is 512 px; a bigger file than this is not one. */
export const THUMBNAIL_MAX_BYTES = 512 * 1024;

export type PhotoCheck = "ok" | "not-jpeg" | "has-metadata";

const MARKER_APP1 = 0xe1;
const MARKER_APP13 = 0xed;
const MARKER_COM = 0xfe;
const MARKER_SOI = 0xd8;
const MARKER_SOS = 0xda;
const MARKER_EOI = 0xd9;

/**
 * Whether the bytes are a JPEG that carries no metadata segment. It reads the segment headers from the start and stops
 * at the scan: a few steps, never the pixels, because a Worker has 10 ms of CPU (ADR 0010 decision 6). APP1 holds Exif
 * (where the place of a photo is) and XMP; APP13 holds IPTC; COM holds free text. A photo the device re-encoded has none
 * of them. A file whose segments do not make a JPEG (a length under 2, a second start, an end before the scan) is not one.
 */
export const checkJpeg = (bytes: Uint8Array): PhotoCheck => {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== MARKER_SOI) return "not-jpeg";
  let at = 2;
  for (;;) {
    while (bytes[at] === 0xff && bytes[at + 1] === 0xff) at += 1;
    if (bytes[at] !== 0xff) return "not-jpeg";
    const marker = bytes[at + 1];
    if (marker === undefined || marker === 0x00 || marker === MARKER_SOI || marker === MARKER_EOI)
      return "not-jpeg";
    if (marker === MARKER_SOS) return "ok";
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      at += 2;
      continue;
    }
    if (marker === MARKER_APP1 || marker === MARKER_APP13 || marker === MARKER_COM)
      return "has-metadata";
    const high = bytes[at + 2];
    const low = bytes[at + 3];
    if (high === undefined || low === undefined) return "not-jpeg";
    const length = (high << 8) + low;
    if (length < 2) return "not-jpeg";
    at += 2 + length;
    if (at >= bytes.length) return "not-jpeg";
  }
};
