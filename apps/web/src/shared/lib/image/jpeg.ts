/**
 * Contract limits, reasons that processing can fail, and metadata rules for the JPEGs that leave the device.
 *
 * The encoder's file is not trusted to be bare: WebKit's (ImageIO) writes an Exif segment and a Photoshop one (IPTC) into
 * the JPEG of a canvas, which the server refuses. So the segments that carry metadata are cut out of the bytes
 * (`stripJpegMetadata`: the container only, the picture is not encoded again) and what is left is read once more with the
 * server's own rule (`checkJpeg`), so a file the server would refuse is never put on the device to be sent.
 */
import { checkJpeg } from "@nabom/domain";
import { Data, Effect } from "effect";
import { type BrowserOperationError, runBrowser, tryPromise } from "../../runtime/index.ts";

export const IMAGE_SIDE = 2048;
export const THUMBNAIL_SIDE = 512;

/**
 * Why a photo could not be made small: `format` (the device cannot open it: a format it has no decoder for, or a file that
 * is no picture), `size` (it is too large for the device to make small in the time a person waits, or it cannot be made small
 * enough), `other` (what was written is not a clean JPEG, or the browser wrote none).
 */
export type UnreadableWhy = "format" | "size" | "other";

export interface PhotoProcessingFailure {
  readonly stage:
    | "worker"
    | "read"
    | "codec_module"
    | "codec_wasm"
    | "decode"
    | "encode"
    | "timeout"
    /* the app closed before the picked file was kept: found when it opens again */
    | "resume";
  readonly errorName: string;
  readonly format?: "jpeg" | "png" | "webp" | "heif" | "unknown" | undefined;
}

export const photoErrorName = (error: unknown): string =>
  error instanceof Error || error instanceof DOMException ? error.name : "UnknownError";

/** The file cannot be read as a picture, or cannot be made small enough, or what was written is not a clean JPEG. */
export class PhotoUnreadable extends Data.TaggedError("PhotoUnreadable")<{
  readonly message: string;
  readonly why: UnreadableWhy;
  readonly failure: PhotoProcessingFailure | undefined;
}> {
  constructor(message: string, why: UnreadableWhy = "other", failure?: PhotoProcessingFailure) {
    super({ message, why, failure });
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

/** The qualities a JPEG is written at, in order: the first is the one that is meant, the next is for a file that is over its limit. */
export const QUALITIES: ReadonlyArray<number> = [0.85, 0.7];

/** The first quality whose file is within `limit` bytes; none of them is a photo that cannot be sent. */
export const withinLimitEffect = <E = never>(
  limit: number,
  make: (quality: number) => Effect.Effect<Blob, E>,
): Effect.Effect<Blob, PhotoUnreadable | E> =>
  Effect.gen(function* () {
    for (const quality of QUALITIES) {
      const blob = yield* make(quality);
      if (blob.size <= limit) return blob;
    }
    return yield* Effect.fail(
      new PhotoUnreadable(`no quality brings the photo under ${limit} bytes`, "size"),
    );
  });

/** The first quality whose file is within `limit` bytes; none of them is a photo that cannot be sent. */
export const withinLimit = (
  limit: number,
  make: (quality: number) => Promise<Blob>,
): Promise<Blob> =>
  runBrowser(
    withinLimitEffect(limit, (quality) =>
      tryPromise(() => make(quality)).pipe(
        Effect.catchTag("BrowserOperationError", ({ cause }) =>
          cause instanceof PhotoUnreadable ? Effect.fail(cause) : Effect.die(cause),
        ),
      ),
    ),
  );

/** A file the server takes: a JPEG that carries no Exif, XMP, IPTC or comment. */
export const assertServerJpegEffect = (
  blob: Blob,
): Effect.Effect<void, PhotoUnreadable | BrowserOperationError> =>
  Effect.gen(function* () {
    const buffer = yield* tryPromise(() => blob.arrayBuffer());
    const verdict = checkJpeg(new Uint8Array(buffer));
    if (verdict !== "ok")
      return yield* Effect.fail(
        new PhotoUnreadable(`the file written is not a clean JPEG: ${verdict}`),
      );
  });

/** A file the server takes: a JPEG that carries no Exif, XMP, IPTC or comment. */
export const assertServerJpeg = (blob: Blob): Promise<void> =>
  runBrowser(
    assertServerJpegEffect(blob).pipe(
      Effect.catchTag("BrowserOperationError", ({ cause }) => Effect.die(cause)),
    ),
  );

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

export const withoutMetadataEffect = (
  blob: Blob,
): Effect.Effect<Blob, PhotoUnreadable | BrowserOperationError> =>
  Effect.gen(function* () {
    const buffer = yield* tryPromise(() => blob.arrayBuffer());
    const clean = yield* Effect.try({
      try: () => stripJpegMetadata(new Uint8Array(buffer)),
      catch: (error) =>
        error instanceof PhotoUnreadable
          ? error
          : new PhotoUnreadable("the file written is not a JPEG"),
    });
    return new Blob([clean], { type: "image/jpeg" });
  });

export const withoutMetadata = (blob: Blob): Promise<Blob> =>
  runBrowser(
    withoutMetadataEffect(blob).pipe(
      Effect.catchTag("BrowserOperationError", ({ cause }) => Effect.die(cause)),
    ),
  );
