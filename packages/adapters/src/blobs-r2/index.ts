import { Blobs } from "@nabom/application";
import { StoreFailed } from "@nabom/kernel";
import { Effect, Layer } from "effect";

const failed = (action: string) => (error: unknown) =>
  new StoreFailed({
    message: `${action}: ${error instanceof Error ? error.message : String(error)}`,
  });

/**
 * The private files of the app on an R2 bucket. The bucket has no public address: a file leaves only through the Worker,
 * which asks who is signed in (ADR 0010 decision 9). R2 refuses a write whose SHA-256 is not the one given.
 */
export const BlobsR2 = (bucket: R2Bucket): Layer.Layer<Blobs> =>
  Layer.succeed(
    Blobs,
    Blobs.of({
      put: Effect.fn("BlobsR2.put")(function* (key, bytes, options) {
        yield* Effect.tryPromise({
          try: () =>
            bucket.put(key, bytes, {
              sha256: options.sha256,
              httpMetadata: { contentType: options.contentType },
            }),
          catch: failed("write a file"),
        });
      }),
      list: Effect.fn("BlobsR2.list")(function* (prefix) {
        const keys: Array<string> = [];
        let cursor: string | undefined;
        for (;;) {
          const page = yield* Effect.tryPromise({
            try: () => bucket.list({ prefix, ...(cursor === undefined ? {} : { cursor }) }),
            catch: failed("list files"),
          });
          for (const object of page.objects) keys.push(object.key);
          if (!page.truncated) return keys;
          cursor = page.cursor;
        }
      }),
      delete: Effect.fn("BlobsR2.delete")(function* (key) {
        yield* Effect.tryPromise({ try: () => bucket.delete(key), catch: failed("delete a file") });
      }),
      get: Effect.fn("BlobsR2.get")(function* (key) {
        const object = yield* Effect.tryPromise({
          try: () => bucket.get(key),
          catch: failed("read a file"),
        });
        return object === null ? undefined : { body: object.body, size: object.size };
      }),
    }),
  );
