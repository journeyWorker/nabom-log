/// <reference lib="webworker" />
/**
 * Read the dimensions before decoding when available, so the browser can return a fitted bitmap. Encode both sizes
 * in this worker to keep large images off the page's main thread and free decoder memory when it is terminated.
 */
import { PHOTO_MAX_BYTES, THUMBNAIL_MAX_BYTES } from "@nabom/domain";
import { Cause, Effect } from "effect";
import { createReader, tagFilter } from "exifreader/core";
import { jpeg, png, webp } from "exifreader/formats";
import { Orientation } from "exifreader/tags/exif";
import { BrowserOperationError, runBrowser, tryPromise } from "../../runtime/index.ts";
import { decodeHeifEffect } from "./heif.ts";
import {
  assertServerJpegEffect,
  fitWithin,
  IMAGE_SIDE,
  photoErrorName,
  type PhotoProcessingFailure,
  PhotoUnreadable,
  THUMBNAIL_SIDE,
  withinLimitEffect,
  withoutMetadataEffect,
  type UnreadableWhy,
} from "./jpeg.ts";

export interface ReduceRequest {
  readonly file: Blob;
}

export type ReduceReply =
  | { readonly ok: true; readonly image: Blob; readonly thumbnail: Blob }
  | { readonly ok: false; readonly why: UnreadableWhy; readonly failure: PhotoProcessingFailure };

type PhotoFormat = NonNullable<PhotoProcessingFailure["format"]>;

const HEADER_BYTES = 512 * 1024;

const reader = createReader({ formats: [jpeg, png, webp], tags: [Orientation], tagFilter });

const HEIF_BRANDS: Readonly<Record<string, true>> = {
  heic: true,
  heix: true,
  hevc: true,
  hevx: true,
  heim: true,
  heis: true,
  hevm: true,
  hevs: true,
  mif1: true,
  msf1: true,
};
const brandAt = (header: DataView, offset: number): string =>
  String.fromCharCode(
    header.getUint8(offset),
    header.getUint8(offset + 1),
    header.getUint8(offset + 2),
    header.getUint8(offset + 3),
  );

/** Check the full File Type Box: AVIF shares generic HEIF brands but uses the browser decoder. */
const isHeif = (header: DataView): boolean => {
  if (header.byteLength < 16 || brandAt(header, 4) !== "ftyp") return false;
  const end = Math.min(header.getUint32(0), header.byteLength);
  if (end < 16) return false;
  const major = brandAt(header, 8);
  if (major === "avif" || major === "avis") return false;
  let heif = Object.hasOwn(HEIF_BRANDS, major);
  for (let offset = 16; offset + 4 <= end; offset += 4) {
    const brand = brandAt(header, offset);
    if (brand === "avif" || brand === "avis") return false;
    heif ||= Object.hasOwn(HEIF_BRANDS, brand);
  }
  return heif;
};

interface PhotoHeader {
  readonly format: PhotoFormat;
  readonly size?: { readonly width: number; readonly height: number } | undefined;
}

const photoHeader = (header: DataView): Effect.Effect<PhotoHeader> =>
  Effect.gen(function* () {
    if (isHeif(header)) return { format: "heif" as const };
    const { file, exif, png, riff } = yield* tryPromise(() =>
      reader.load(header, {
        expanded: true,
        includeTags: {
          file: ["FileType", "Image Width", "Image Height"],
          exif: ["Orientation"],
          png: ["Image Width", "Image Height"],
          riff: ["ImageWidth", "ImageHeight"],
        },
      }),
    );
    const kind = file?.FileType?.value;
    const format: PhotoFormat =
      kind === "jpeg" || kind === "png" || kind === "webp" ? kind : "unknown";
    const width =
      file?.["Image Width"]?.value ?? png?.["Image Width"]?.value ?? riff?.ImageWidth?.value;
    const height =
      file?.["Image Height"]?.value ?? png?.["Image Height"]?.value ?? riff?.ImageHeight?.value;
    const orientation = exif?.Orientation?.value ?? 1;
    const size =
      width && height
        ? orientation >= 5 && orientation <= 8
          ? { width: height, height: width }
          : { width, height }
        : undefined;
    return { format, size };
  }).pipe(
    Effect.catchTag("BrowserOperationError", ({ cause: error }) =>
      Effect.gen(function* () {
        // Truncated or unsupported metadata gives no dimensions; the browser still validates the pixels.
        const name = photoErrorName(error);
        if (name !== "MetadataMissingError" && name !== "UnsupportedFormatError")
          yield* Effect.logWarning("the photo's header could not be read").pipe(
            Effect.annotateLogs({ cause: error }),
          );
        return { format: "unknown" as const };
      }),
    ),
  );

/** The picture, at the size it is sent at: asked of the browser at that size when the file says how big it is. */
const decode = (
  file: Blob,
  { size: seen, format }: PhotoHeader,
): Effect.Effect<ImageBitmap, PhotoUnreadable | BrowserOperationError> => {
  if (format === "heif") return decodeHeifEffect(file);
  const target = seen === undefined ? undefined : fitWithin(seen.width, seen.height, IMAGE_SIDE);
  if (
    target !== undefined &&
    seen !== undefined &&
    (target.width < seen.width || target.height < seen.height)
  ) {
    return tryPromise(() =>
      createImageBitmap(file, {
        imageOrientation: "from-image",
        resizeWidth: target.width,
        resizeHeight: target.height,
        resizeQuality: "high",
      }),
    );
  }
  return tryPromise(() => createImageBitmap(file, { imageOrientation: "from-image" }));
};

/** One JPEG of the bitmap fitted to `side`: drawn on a white matte (a PNG with a clear background would turn black), written, cleaned and checked. */
const jpegOf = (
  source: ImageBitmap,
  side: number,
  limit: number,
): Effect.Effect<Blob, PhotoUnreadable | BrowserOperationError> =>
  Effect.acquireUseRelease(
    Effect.sync(() => {
      const size = fitWithin(source.width, source.height, side);
      return { size, canvas: new OffscreenCanvas(size.width, size.height) };
    }),
    ({ size, canvas }) =>
      Effect.gen(function* () {
        const context = canvas.getContext("2d");
        if (context === null)
          return yield* Effect.fail(new PhotoUnreadable("the browser has no 2d canvas"));
        context.fillStyle = "white";
        context.fillRect(0, 0, size.width, size.height);
        context.imageSmoothingQuality = "high";
        context.drawImage(source, 0, 0, size.width, size.height);
        const blob = yield* withinLimitEffect(limit, (quality) =>
          tryPromise(() => canvas.convertToBlob({ type: "image/jpeg", quality })).pipe(
            Effect.flatMap(withoutMetadataEffect),
          ),
        );
        yield* assertServerJpegEffect(blob);
        return blob;
      }),
    ({ canvas }) =>
      Effect.sync(() => {
        // a canvas keeps its pixels until it is let go
        canvas.width = 0;
        canvas.height = 0;
      }),
  );

const encode = (
  decoded: ImageBitmap,
): Effect.Effect<ReduceReply, PhotoUnreadable | BrowserOperationError> =>
  Effect.acquireUseRelease(
    Effect.succeed(decoded),
    (bitmap) =>
      Effect.gen(function* () {
        const image = yield* jpegOf(bitmap, IMAGE_SIDE, PHOTO_MAX_BYTES);
        const size = fitWithin(bitmap.width, bitmap.height, THUMBNAIL_SIDE);
        // the thumbnail is made from the bitmap that is held: the file is not decoded again
        return yield* Effect.acquireUseRelease(
          tryPromise(() =>
            createImageBitmap(bitmap, {
              resizeWidth: size.width,
              resizeHeight: size.height,
              resizeQuality: "high",
            }),
          ),
          (small) =>
            Effect.gen(function* () {
              const thumbnail = yield* jpegOf(small, THUMBNAIL_SIDE, THUMBNAIL_MAX_BYTES);
              return { ok: true as const, image, thumbnail };
            }),
          (small) => Effect.sync(() => small.close()),
        );
      }),
    (bitmap) => Effect.sync(() => bitmap.close()),
  );

const reduce = (file: Blob): Effect.Effect<ReduceReply> => {
  let stage: PhotoProcessingFailure["stage"] = "read";
  let format: PhotoFormat | undefined;
  return Effect.gen(function* () {
    const headerBuffer = yield* tryPromise(() => file.slice(0, HEADER_BYTES).arrayBuffer());
    const header = yield* photoHeader(new DataView(headerBuffer));
    format = header.format;
    stage = "decode";
    const decoded = yield* decode(file, header);
    stage = "encode";
    return yield* encode(decoded);
  }).pipe(
    // failure-policy: worker boundary replies with structured { ok: false, why, failure } for typed failures and browser defects so the caller receives stage and errorName
    Effect.catchCause((cause) =>
      Effect.sync((): ReduceReply => {
        const raw = Cause.squash(cause);
        const error = raw instanceof BrowserOperationError ? raw.cause : raw;
        const errorName = photoErrorName(error);
        const known = error instanceof PhotoUnreadable ? error : undefined;
        const cannotDecode =
          stage === "decode" &&
          (errorName === "InvalidStateError" ||
            errorName === "EncodingError" ||
            errorName === "NotSupportedError");
        return {
          ok: false,
          why:
            known?.why ??
            (error instanceof RangeError ? "size" : cannotDecode ? "format" : "other"),
          failure: { stage, errorName, ...known?.failure, format },
        };
      }),
    ),
  );
};

self.onmessage = (event: MessageEvent<ReduceRequest>): void => {
  void runBrowser(reduce(event.data.file)).then((reply) => self.postMessage(reply));
};
