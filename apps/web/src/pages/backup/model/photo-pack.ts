/**
 * The photos of an export as zips the device makes (ADR 0014 decision 4, `shared/lib/zip.ts`). The list is the
 * bundle's `photos[]`; each photo's file is its 2048 px original (`GET /v1/photos/{id}/image`). A zip is held in memory
 * while it is made, so it stops at `PACK_MAX_BYTES` and the next one begins at the photo that did not fit: a library
 * of years comes down as several files, each made when the person presses for it (a browser saves one file for one
 * press; several at once is asked about).
 */
import { BundlePhoto } from "@nabom/domain";
import { Effect, Result, Schema } from "effect";
import { fitsPack, PACK_MAX_BYTES, packedSize, type PackEntry } from "~/shared/lib/zip.ts";
import { runBrowser, tryPromise } from "~/shared/runtime/index.ts";

export type { BundlePhoto };

const decodePhotos = Schema.decodeUnknownResult(
  Schema.fromJsonString(Schema.Struct({ photos: Schema.optionalKey(Schema.Array(BundlePhoto)) })),
);

/** The list of photos a bundle's text holds; none of it is read but `photos`. */
export const photosOfBundle = (text: string): ReadonlyArray<BundlePhoto> => {
  const decoded = decodePhotos(text);
  if (Result.isFailure(decoded)) throw new Error("the photos of the bundle do not read");
  return decoded.success.photos ?? [];
};

/** A photo that was fetched and did not fit the zip that was being made: it begins the next one. */
export interface Carried {
  readonly index: number;
  readonly file: Blob;
}

export interface PackMade {
  readonly entries: ReadonlyArray<PackEntry>;
  /** The index of the photo the next zip begins at; the list's length when there is no next. */
  readonly next: number;
  readonly carried: Carried | undefined;
  /** Photos the server no longer has, which are left out. */
  readonly missing: number;
  /** The bytes the entries take in the zip. */
  readonly used: number;
  /** What stopped the zip before its end: the photo at `next` was not fetched, and the entries before it are kept to go on from. */
  readonly failure?: unknown;
}

/**
 * One zip's photos, from `from` on: each is fetched (`fetchPhoto`: its file, or `undefined` when the server has none) and
 * taken while the zip is within `max`. `onPhoto` is told how many photos of the list are done. A photo that cannot be
 * fetched does not take the zip with it: the result says what stopped it (`failure`) with the entries fetched so far, and
 * a call with them (`entries`, `used`) from `next` goes on, so a long zip is not begun again for one bad request.
 */
export const makePack = (input: {
  readonly photos: ReadonlyArray<BundlePhoto>;
  readonly from: number;
  readonly carried: Carried | undefined;
  /** What the zip already holds when this goes on from a failure. */
  readonly entries?: ReadonlyArray<PackEntry>;
  readonly used?: number;
  readonly fetchPhoto: (photo: BundlePhoto) => Promise<Blob | undefined>;
  readonly onPhoto: (done: number) => void;
  readonly max?: number;
}): Promise<PackMade> =>
  runBrowser(
    Effect.gen(function* () {
      const { photos, from, fetchPhoto, onPhoto, max = PACK_MAX_BYTES } = input;
      const entries: Array<PackEntry> = [...(input.entries ?? [])];
      let used = input.used ?? 0;
      let missing = 0;
      for (let index = from; index < photos.length; index += 1) {
        const photo = photos[index];
        if (photo === undefined) continue;
        let file: Blob | undefined;
        if (input.carried?.index === index) {
          file = input.carried.file;
        } else {
          const fetched = yield* tryPromise(() => fetchPhoto(photo)).pipe(
            Effect.map((blob) => ({ ok: true as const, blob })),
            Effect.catchTag("BrowserOperationError", ({ cause }) =>
              Effect.succeed({ ok: false as const, failure: cause }),
            ),
          );
          if (!fetched.ok) {
            return {
              entries,
              used,
              next: index,
              carried: undefined,
              missing,
              failure: fetched.failure,
            };
          }
          file = fetched.blob;
        }
        if (file === undefined) {
          missing += 1;
          onPhoto(index + 1);
          continue;
        }
        if (!fitsPack(used, file.size, max))
          return { entries, used, next: index, carried: { index, file }, missing };
        entries.push({ name: photo.file, file });
        used += packedSize(file.size);
        onPhoto(index + 1);
      }
      return { entries, used, next: photos.length, carried: undefined, missing };
    }),
  );
