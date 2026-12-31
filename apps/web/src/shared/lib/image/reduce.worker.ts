/// <reference lib="webworker" />
/**
 * Read the dimensions before decoding when available, so the browser can return a fitted bitmap. Encode both sizes
 * in this worker to keep large images off the page's main thread and free decoder memory when it is terminated.
 */
import { PHOTO_MAX_BYTES, THUMBNAIL_MAX_BYTES } from "@nabom/domain";
import { createReader, tagFilter } from "exifreader/core";
import { jpeg, png, webp } from "exifreader/formats";
import { Orientation } from "exifreader/tags/exif";
import {
  assertServerJpeg,
  fitWithin,
  IMAGE_SIDE,
  photoErrorName,
  type PhotoProcessingFailure,
  PhotoUnreadable,
  THUMBNAIL_SIDE,
  withinLimit,
  withoutMetadata,
  type UnreadableWhy,
} from "./jpeg.ts";
import { decodeHeif } from "./heif.ts";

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

const photoHeader = async (header: DataView): Promise<PhotoHeader> => {
  if (isHeif(header)) return { format: "heif" };
  try {
    const { file, exif, png, riff } = await reader.load(header, {
      expanded: true,
      includeTags: {
        file: ["FileType", "Image Width", "Image Height"],
        exif: ["Orientation"],
        png: ["Image Width", "Image Height"],
        riff: ["ImageWidth", "ImageHeight"],
      },
    });
    const kind = file?.FileType?.value;
    const format = kind === "jpeg" || kind === "png" || kind === "webp" ? kind : "unknown";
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
  } catch (error) {
    // Truncated or unsupported metadata gives no dimensions; the browser still validates the pixels.
    const name = photoErrorName(error);
    if (name !== "MetadataMissingError" && name !== "UnsupportedFormatError")
      console.warn("the photo's header could not be read", error);
    return { format: "unknown" };
  }
};

/** The picture, at the size it is sent at: asked of the browser at that size when the file says how big it is. */
const decode = (file: Blob, { size: seen, format }: PhotoHeader): Promise<ImageBitmap> => {
  if (format === "heif") return decodeHeif(file);
  const target = seen === undefined ? undefined : fitWithin(seen.width, seen.height, IMAGE_SIDE);
  if (
    target !== undefined &&
    seen !== undefined &&
    (target.width < seen.width || target.height < seen.height)
  ) {
    return createImageBitmap(file, {
      imageOrientation: "from-image",
      resizeWidth: target.width,
      resizeHeight: target.height,
      resizeQuality: "high",
    });
  }
  return createImageBitmap(file, { imageOrientation: "from-image" });
};

/** One JPEG of the bitmap fitted to `side`: drawn on a white matte (a PNG with a clear background would turn black), written, cleaned and checked. */
const jpegOf = async (source: ImageBitmap, side: number, limit: number): Promise<Blob> => {
  const size = fitWithin(source.width, source.height, side);
  const canvas = new OffscreenCanvas(size.width, size.height);
  try {
    const context = canvas.getContext("2d");
    if (context === null) throw new PhotoUnreadable("the browser has no 2d canvas");
    context.fillStyle = "white";
    context.fillRect(0, 0, size.width, size.height);
    context.imageSmoothingQuality = "high";
    context.drawImage(source, 0, 0, size.width, size.height);
    const blob = await withinLimit(limit, async (quality) =>
      withoutMetadata(await canvas.convertToBlob({ type: "image/jpeg", quality })),
    );
    await assertServerJpeg(blob);
    return blob;
  } finally {
    // a canvas keeps its pixels until it is let go
    canvas.width = 0;
    canvas.height = 0;
  }
};

const encode = async (decoded: ImageBitmap): Promise<ReduceReply> => {
  try {
    const image = await jpegOf(decoded, IMAGE_SIDE, PHOTO_MAX_BYTES);
    const size = fitWithin(decoded.width, decoded.height, THUMBNAIL_SIDE);
    // the thumbnail is made from the bitmap that is held: the file is not decoded again
    const small = await createImageBitmap(decoded, {
      resizeWidth: size.width,
      resizeHeight: size.height,
      resizeQuality: "high",
    });
    try {
      return {
        ok: true,
        image,
        thumbnail: await jpegOf(small, THUMBNAIL_SIDE, THUMBNAIL_MAX_BYTES),
      };
    } finally {
      small.close();
    }
  } finally {
    decoded.close();
  }
};

const reduce = async (file: Blob): Promise<ReduceReply> => {
  let stage: PhotoProcessingFailure["stage"] = "read";
  let format: PhotoFormat | undefined;
  try {
    const header = await photoHeader(new DataView(await file.slice(0, HEADER_BYTES).arrayBuffer()));
    format = header.format;
    stage = "decode";
    const decoded = await decode(file, header);
    stage = "encode";
    return await encode(decoded);
  } catch (error) {
    const errorName = photoErrorName(error);
    const known = error instanceof PhotoUnreadable ? error : undefined;
    const cannotDecode =
      stage === "decode" &&
      (errorName === "InvalidStateError" ||
        errorName === "EncodingError" ||
        errorName === "NotSupportedError");
    return {
      ok: false,
      why: known?.why ?? (error instanceof RangeError ? "size" : cannotDecode ? "format" : "other"),
      failure: { stage, errorName, ...known?.failure, format },
    };
  }
};

self.onmessage = (event: MessageEvent<ReduceRequest>): void => {
  void reduce(event.data.file).then((reply) => self.postMessage(reply));
};
