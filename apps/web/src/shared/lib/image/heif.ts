import { Effect } from "effect";
import wasmUrl from "libheif-js/libheif-wasm/libheif.wasm?url";
import { runBrowser } from "../../runtime/index.ts";
import {
  fitWithin,
  IMAGE_SIDE,
  photoErrorName,
  PhotoUnreadable,
  type UnreadableWhy,
} from "./jpeg.ts";

const decodeWhy = (error: unknown, errorName: string): UnreadableWhy =>
  error instanceof RangeError
    ? "size"
    : errorName === "InvalidStateError" ||
        errorName === "EncodingError" ||
        errorName === "NotSupportedError"
      ? "format"
      : "other";

const loadHeifEffect = Effect.gen(function* () {
  // Only HEIF selects this decoder plug-in. A static import loads the code for ordinary JPEGs too.
  const { default: load } = yield* Effect.tryPromise({
    try: () => import("libheif-js/libheif-wasm/libheif.js"),
    catch: (error) =>
      new PhotoUnreadable("HEIF decoder did not load", "other", {
        stage: "codec_module",
        errorName: photoErrorName(error),
      }),
  });
  return yield* Effect.tryPromise({
    try: () => Promise.resolve(load({ locateFile: () => wasmUrl })),
    catch: (error) =>
      new PhotoUnreadable("HEIF decoder did not load", "other", {
        stage: "codec_wasm",
        errorName: photoErrorName(error),
      }),
  });
});

export const decodeHeifEffect = (file: Blob): Effect.Effect<ImageBitmap, PhotoUnreadable> =>
  Effect.gen(function* () {
    const { HeifDecoder } = yield* loadHeifEffect;
    const bytes = yield* Effect.tryPromise({
      try: () => file.arrayBuffer(),
      catch: (error) =>
        new PhotoUnreadable("HEIF file could not be read", "other", {
          stage: "read",
          errorName: photoErrorName(error),
        }),
    });
    const images = yield* Effect.try({
      try: () => new HeifDecoder().decode(new Uint8Array(bytes)),
      catch: (error) => {
        const errorName = photoErrorName(error);
        return new PhotoUnreadable("HEIF could not be decoded", decodeWhy(error, errorName), {
          stage: "decode",
          errorName,
        });
      },
    });
    return yield* Effect.acquireUseRelease(
      Effect.succeed(images),
      (decodedImages) =>
        Effect.gen(function* () {
          const primary = decodedImages.find((image) => image.is_primary());
          if (primary === undefined)
            return yield* Effect.fail(new PhotoUnreadable("HEIF has no primary image", "format"));
          const width = primary.get_width();
          const height = primary.get_height();
          const pixels = new ImageData(width, height);
          const data = yield* Effect.callback<ImageData, PhotoUnreadable>((resume) => {
            // libheif applies the container's rotation, mirror and crop when decoding the primary image.
            primary.display(pixels, (decoded) => {
              if (decoded === null)
                resume(
                  Effect.fail(new PhotoUnreadable("HEIF pixels could not be decoded", "format")),
                );
              else resume(Effect.succeed(decoded));
            });
          });
          const size = fitWithin(width, height, IMAGE_SIDE);
          return yield* Effect.tryPromise({
            try: () =>
              createImageBitmap(data, {
                resizeWidth: size.width,
                resizeHeight: size.height,
                resizeQuality: "high",
              }),
            catch: (error) => {
              const errorName = photoErrorName(error);
              return new PhotoUnreadable(
                "HEIF bitmap could not be created",
                decodeWhy(error, errorName),
                { stage: "decode", errorName },
              );
            },
          });
        }),
      (decodedImages) =>
        Effect.sync(() => {
          for (const image of decodedImages) image.free();
        }),
    );
  });

export const decodeHeif = (file: Blob): Promise<ImageBitmap> => runBrowser(decodeHeifEffect(file));
