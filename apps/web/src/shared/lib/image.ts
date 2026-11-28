/**
 * A photo as it leaves the device: two JPEGs the browser draws again from the pixels (a long side of 2048 px and a
 * thumbnail of 512 px), so nothing of the original file comes with them (no place, no device, no time: ADR 0010).
 * The browser's own decoder reads the file (`createImageBitmap`, which also turns a photo by its rotation and reads a
 * HEIC where the browser has the codec) and its own encoder writes it (`canvas.toBlob`); the file input of the screen
 * only offers JPEG and PNG, and iOS hands a HEIC over as a JPEG.
 *
 * The encoder's file is not trusted to be bare: WebKit's (ImageIO) writes an Exif segment and a Photoshop one (IPTC)
 * into the JPEG of a canvas, which the server refuses. So the segments that carry metadata are cut out of the bytes
 * (`stripJpegMetadata`: the container only, the picture is not encoded again) and what is left is read once more with
 * the server's own rule (`checkJpeg`), so a file the server would refuse is never put on the device to be sent.
 */
import { checkJpeg, PHOTO_MAX_BYTES, THUMBNAIL_MAX_BYTES } from "@nabom/domain";

export const IMAGE_SIDE = 2048;
export const THUMBNAIL_SIDE = 512;

export interface ReducedPhoto {
  readonly image: Blob;
  readonly thumbnail: Blob;
}

/** The file cannot be read as a picture, or cannot be made small enough, or what was written is not a clean JPEG. */
export class PhotoUnreadable extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PhotoUnreadable";
  }
}

/** The size that fits a long side of `side`, never larger than the picture itself. */
export const fitWithin = (
  width: number,
  height: number,
  side: number,
): { readonly width: number; readonly height: number } => {
  const scale = Math.min(1, side / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
};

/** What is tried, in order, to bring a file under its limit: the same size at a lower quality, then smaller. */
export const STEPS: ReadonlyArray<{ readonly scale: number; readonly quality: number }> = [
  { scale: 1, quality: 0.85 },
  { scale: 1, quality: 0.7 },
  { scale: 0.75, quality: 0.7 },
  { scale: 0.5, quality: 0.6 },
];

/** The first step whose file is within `limit` bytes. */
export const firstWithin = async (
  limit: number,
  make: (step: (typeof STEPS)[number]) => Promise<Blob>,
): Promise<Blob> => {
  for (const step of STEPS) {
    const blob = await make(step);
    if (blob.size <= limit) return blob;
  }
  throw new PhotoUnreadable(`no step brings the photo under ${limit} bytes`);
};

/** A file the server takes: a JPEG that carries no Exif, XMP, IPTC or comment. */
export const assertServerJpeg = async (blob: Blob): Promise<void> => {
  const verdict = checkJpeg(new Uint8Array(await blob.arrayBuffer()));
  if (verdict !== "ok")
    throw new PhotoUnreadable(`the file written is not a clean JPEG: ${verdict}`);
};

const MARKER_SOS = 0xda;
/** The segments before the scan that are kept: JFIF (APP0), the colour profile (APP2), Adobe's colour flag (APP14). */
const KEPT_MARKERS: ReadonlySet<number> = new Set([0xe0, 0xe2, 0xee]);

/**
 * The JPEG without the segments that can carry what the person did not choose to send: every application segment but
 * JFIF, the colour profile and Adobe's flag (Exif and XMP are APP1, IPTC is APP13), and comments. The segments are
 * copied as they are; from the scan on nothing is read, so the picture is the same bytes.
 */
export const stripJpegMetadata = (bytes: Uint8Array): Uint8Array<ArrayBuffer> => {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8)
    throw new PhotoUnreadable("the file written is not a JPEG");
  const parts: Array<Uint8Array> = [bytes.subarray(0, 2)];
  let at = 2;
  while (at + 4 <= bytes.length) {
    const marker = bytes[at + 1] ?? 0;
    if (bytes[at] !== 0xff) break;
    if (marker === MARKER_SOS) {
      parts.push(bytes.subarray(at));
      const joined = new Uint8Array(parts.reduce((total, part) => total + part.length, 0));
      let to = 0;
      for (const part of parts) {
        joined.set(part, to);
        to += part.length;
      }
      return joined;
    }
    const end = at + 2 + (((bytes[at + 2] ?? 0) << 8) + (bytes[at + 3] ?? 0));
    if (end <= at + 3 || end > bytes.length) break;
    const kept = marker < 0xe0 || marker > 0xfe ? true : KEPT_MARKERS.has(marker);
    if (kept) parts.push(bytes.subarray(at, end));
    at = end;
  }
  throw new PhotoUnreadable("the file written is not a JPEG whose segments can be read");
};

const withoutMetadata = async (blob: Blob): Promise<Blob> =>
  new Blob([stripJpegMetadata(new Uint8Array(await blob.arrayBuffer()))], { type: "image/jpeg" });

type Drawable = ImageBitmap | HTMLCanvasElement;

const canvasOf = (source: Drawable, width: number, height: number): HTMLCanvasElement => {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (context === null) throw new PhotoUnreadable("the browser has no 2d canvas");
  // a PNG with a clear background would turn black as a JPEG: a white matte, not a theme colour
  context.fillStyle = "white";
  context.fillRect(0, 0, width, height);
  context.imageSmoothingQuality = "high";
  context.drawImage(source, 0, 0, width, height);
  return canvas;
};

const jpegOf = (canvas: HTMLCanvasElement, quality: number): Promise<Blob> => {
  const { promise, resolve, reject } = Promise.withResolvers<Blob>();
  canvas.toBlob(
    (blob) =>
      blob === null ? reject(new PhotoUnreadable("the browser wrote no JPEG")) : resolve(blob),
    "image/jpeg",
    quality,
  );
  return promise;
};

/** One size of the photo, at the first step that fits its limit, checked as the server will check it. */
const encode = async (source: Drawable, side: number, limit: number): Promise<Blob> => {
  const size = fitWithin(source.width, source.height, side);
  const blob = await firstWithin(limit, async ({ scale, quality }) => {
    const canvas = canvasOf(
      source,
      Math.max(1, Math.round(size.width * scale)),
      Math.max(1, Math.round(size.height * scale)),
    );
    try {
      return await withoutMetadata(await jpegOf(canvas, quality));
    } finally {
      // a canvas keeps its pixels until it is let go; Safari counts them against the page
      canvas.width = 0;
      canvas.height = 0;
    }
  });
  await assertServerJpeg(blob);
  return blob;
};

/** The two JPEGs of a picked file. A file that is not a picture, or that cannot be made small enough, is `PhotoUnreadable`. */
export const reducePhoto = async (file: Blob): Promise<ReducedPhoto> => {
  let source: ImageBitmap;
  try {
    source = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch (cause) {
    throw new PhotoUnreadable(`the browser cannot read the file: ${String(cause)}`);
  }
  try {
    const image = await encode(source, IMAGE_SIDE, PHOTO_MAX_BYTES);
    // the thumbnail is drawn from the same bitmap: the file is decoded once
    const thumbnail = await encode(source, THUMBNAIL_SIDE, THUMBNAIL_MAX_BYTES);
    return { image, thumbnail };
  } finally {
    source.close();
  }
};
