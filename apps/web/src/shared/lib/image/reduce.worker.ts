/// <reference lib="webworker" />
/**
 * The work of making a photo small, in a worker of its own (`reduce.ts` starts it and asks): the picture is decoded
 * straight to the size it is sent at (`createImageBitmap` with a size, turned by its rotation), drawn on an
 * `OffscreenCanvas` and written as a JPEG once; the thumbnail is made from that bitmap, so the file is decoded once. The
 * page is not held while a photo of fifty million pixels is worked on, and what is held while it is lives in the worker,
 * which ends with it.
 *
 * The size comes from the file's header (`size.ts`). A file whose header is not read (a format the browser opens and
 * this does not look into) is decoded whole and made to fit by the canvas: that is what it takes to know its size.
 */
import { PHOTO_MAX_BYTES, THUMBNAIL_MAX_BYTES } from "@nabom/domain";
import {
  assertServerJpeg,
  fitWithin,
  IMAGE_SIDE,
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
  | { readonly ok: false; readonly why: UnreadableWhy; readonly message: string };

/** The picture, at the size it is sent at: asked of the browser at that size when the file says how big it is. */
const decode = async (file: Blob): Promise<ImageBitmap> => {
  try {
    const header = new Uint8Array(await file.slice(0, HEADER_BYTES).arrayBuffer());
    if (isHeif(header)) return await decodeHeif(file);
    const seen = seenSizeOf(header);
    const target = seen === undefined ? undefined : fitWithin(seen.width, seen.height, IMAGE_SIDE);
    if (target !== undefined && seen !== undefined && target.width < seen.width) {
      const small = await createImageBitmap(file, {
        imageOrientation: "from-image",
        resizeWidth: target.width,
        resizeHeight: target.height,
        resizeQuality: "high",
      });
      // a browser that turns the photo after it sizes it (or ignores the size) gives another size: it is used as it is and fitted below
      return small;
    }
    return await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch (cause) {
    if (cause instanceof PhotoUnreadable) throw cause;
    throw new PhotoUnreadable(`the browser cannot read the file: ${String(cause)}`, "format");
  }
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

const reduce = async (file: Blob): Promise<ReduceReply> => {
  const decoded = await decode(file);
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

self.onmessage = (event: MessageEvent<ReduceRequest>): void => {
  void reduce(event.data.file).then(
    (reply) => self.postMessage(reply),
    (error: unknown) =>
      self.postMessage({
        ok: false,
        why: error instanceof PhotoUnreadable ? error.why : "other",
        message: String(error),
      } satisfies ReduceReply),
  );
};
