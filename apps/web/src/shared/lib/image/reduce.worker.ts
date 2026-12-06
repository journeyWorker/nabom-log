/// <reference lib="webworker" />
/**
 * The photo is reduced in a dedicated worker. When the header gives its dimensions (`size.ts`), ask the browser for
 * the fitted, oriented bitmap. Encode it once on an OffscreenCanvas, then use it again for the thumbnail. Decoding
 * does not block the page, and terminating the worker releases its resources.
 */
import { PHOTO_MAX_BYTES, THUMBNAIL_MAX_BYTES } from "@nabom/domain";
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
import { decodeHeif, isHeif } from "./heif.ts";
import { HEADER_BYTES, seenSizeOf } from "./size.ts";

export interface ReduceRequest {
  readonly file: Blob;
}

export type ReduceReply =
  | { readonly ok: true; readonly image: Blob; readonly thumbnail: Blob }
  | { readonly ok: false; readonly why: UnreadableWhy; readonly failure: PhotoProcessingFailure };

type PhotoFormat = NonNullable<PhotoProcessingFailure["format"]>;

const formatOf = (header: Uint8Array): PhotoFormat => {
  if (header[0] === 0xff && header[1] === 0xd8) return "jpeg";
  if (header[0] === 0x89 && header[1] === 0x50 && header[2] === 0x4e && header[3] === 0x47)
    return "png";
  if (isHeif(header)) return "heif";
  if (header.length >= 12) {
    const view = new DataView(header.buffer, header.byteOffset, header.byteLength);
    if (view.getUint32(0) === 0x52494646 && view.getUint32(8) === 0x57454250) return "webp";
  }
  return "unknown";
};

/** The picture, at the size it is sent at: asked of the browser at that size when the file says how big it is. */
const decode = (file: Blob, header: Uint8Array, format: PhotoFormat): Promise<ImageBitmap> => {
  if (format === "heif") return decodeHeif(file);
  const seen = seenSizeOf(header);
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
    const header = new Uint8Array(await file.slice(0, HEADER_BYTES).arrayBuffer());
    format = formatOf(header);
    stage = "decode";
    const decoded = await decode(file, header, format);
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
