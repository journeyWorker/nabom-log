import { Effect } from "effect";
import {
  ApiError,
  callAll,
  NetworkError,
  PHOTO_UPLOAD_PATH,
  photoForm,
  photosList,
  upload,
} from "~/shared/api/index.ts";
import { reducePhoto } from "~/shared/lib/image/index.ts";
import { BrowserOperationError, runBrowser, tryPromise } from "~/shared/runtime/index.ts";
import { reportPhotoFailure } from "~/shared/telemetry/index.ts";

/** What became of the photos of a pack: the ones put on the server, the ones it already had, and the ones left, by why. */
export interface PhotoTally {
  readonly total: number;
  readonly uploaded: number;
  readonly already: number;
  readonly unreadable: number;
  readonly refused: number;
  readonly network: number;
}

export const EMPTY_TALLY: PhotoTally = {
  total: 0,
  uploaded: 0,
  already: 0,
  unreadable: 0,
  refused: 0,
  network: 0,
};

/**
 * The photos of a pack that the restore's records point at go up one at a time by the way every photo goes (reduced on
 * the device so no place or device comes with it, then `POST /v1/photos`); the server's own refusal stands. The records
 * are already restored, so a photo that does not go up leaves the text of the days whole. The photos the account has
 * are what the records name (`photos.list`); a photo of the pack that no record names is not sent. A photo the server
 * already holds (`PHOTO_CONFLICT`: the same id) is counted as there, so a pack can be sent again to finish.
 */
export const uploadPack = (input: {
  readonly ids: ReadonlyArray<string>;
  readonly read: (id: string) => Blob;
  readonly onPhoto: (done: PhotoTally) => void;
  readonly signal: AbortSignal;
}): Promise<PhotoTally> =>
  runBrowser(
    Effect.gen(function* () {
      const listed = yield* tryPromise(() => callAll(photosList, { limit: 200 }, input.signal));
      const named = new Set(listed.items.map((each) => each.id));
      const ids = input.ids.filter((id) => named.has(id));
      let tally: PhotoTally = { ...EMPTY_TALLY, total: ids.length };
      for (const [at, id] of ids.entries()) {
        if (input.signal.aborted) break;
        let file: Blob | undefined;
        const sent = yield* Effect.gen(function* () {
          const readFile = yield* Effect.try({
            try: () => input.read(id),
            catch: (cause) => new BrowserOperationError({ cause }),
          });
          file = readFile;
          const reduced = yield* tryPromise(() => reducePhoto(readFile, input.signal));
          const form = yield* tryPromise(() => photoForm(id, reduced));
          yield* tryPromise(() => upload(PHOTO_UPLOAD_PATH, form, undefined, input.signal));
          return { ok: true as const };
        }).pipe(
          Effect.catchTag("BrowserOperationError", ({ cause }) =>
            Effect.succeed({ ok: false as const, error: cause }),
          ),
        );
        if (sent.ok) {
          tally = { ...tally, uploaded: tally.uploaded + 1 };
        } else {
          const { error } = sent;
          reportPhotoFailure(error, file);
          if (input.signal.aborted) return { ...tally, network: tally.network + (ids.length - at) };
          if (error instanceof NetworkError || (error instanceof ApiError && error.retryable)) {
            // no connection, or a server that says to try again: this photo and the ones after it wait for another try
            return { ...tally, network: tally.network + (ids.length - at) };
          }
          if (error instanceof ApiError)
            tally =
              error.code === "PHOTO_CONFLICT"
                ? { ...tally, already: tally.already + 1 }
                : { ...tally, refused: tally.refused + 1 };
          else tally = { ...tally, unreadable: tally.unreadable + 1 };
        }
        input.onPhoto(tally);
      }
      return tally;
    }).pipe(Effect.catchTag("BrowserOperationError", ({ cause }) => Effect.die(cause))),
  );
