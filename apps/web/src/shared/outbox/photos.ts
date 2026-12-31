import { Effect } from "effect";
import { runBrowser, tryPromise } from "../runtime/index.ts";
import type { StoredPhotoFile } from "./db.ts";

export type PhotoFiles = { readonly image: Blob; readonly thumbnail: Blob };

/** IndexedDB in WebKit's non-persistent sessions can store bytes, but cannot store Blob/File objects. */
export const photoBytes = ({ image, thumbnail }: PhotoFiles) =>
  runBrowser(
    Effect.gen(function* () {
      const [full, small] = yield* Effect.all(
        [tryPromise(() => image.arrayBuffer()), tryPromise(() => thumbnail.arrayBuffer())],
        { concurrency: "unbounded" },
      );
      return {
        image: { data: full, type: image.type },
        thumbnail: { data: small, type: thumbnail.type },
      };
    }).pipe(Effect.catchTag("BrowserOperationError", ({ cause }) => Effect.die(cause))),
  );

export const photoBlob = (file: StoredPhotoFile): Blob =>
  "data" in file ? new Blob([file.data], { type: file.type }) : file;
