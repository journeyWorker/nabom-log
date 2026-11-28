/**
 * The photos of an export as zips the device makes (ADR 0014 decision 4, `shared/lib/zip.ts`). The list is the
 * bundle's `photos[]`; each photo's file is its 2048 px original (`GET /v1/photos/{id}/image`). A zip is held in memory
 * while it is made, so it stops at `PACK_MAX_BYTES` and the next one begins at the photo that did not fit: a library
 * of years comes down as several files, each made when the person presses for it (a browser saves one file for one
 * press; several at once is asked about).
 */
import { BundlePhoto } from "@nabom/domain";
import { Result, Schema } from "effect";
import { fitsPack, PACK_MAX_BYTES, packedSize, type PackEntry } from "~/shared/lib/zip.ts";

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
}

/**
 * One zip's photos, from `from` on: each is fetched (`fetchPhoto`: its file, or `undefined` when the server has none) and
 * taken while the zip is within `max`. `onPhoto` is told how many photos of the list are done.
 */
export const makePack = async (input: {
  readonly photos: ReadonlyArray<BundlePhoto>;
  readonly from: number;
  readonly carried: Carried | undefined;
  readonly fetchPhoto: (photo: BundlePhoto) => Promise<Blob | undefined>;
  readonly onPhoto: (done: number) => void;
  readonly max?: number;
}): Promise<PackMade> => {
  const { photos, from, fetchPhoto, onPhoto, max = PACK_MAX_BYTES } = input;
  const entries: Array<PackEntry> = [];
  let used = 0;
  let missing = 0;
  for (let index = from; index < photos.length; index += 1) {
    const photo = photos[index];
    if (photo === undefined) continue;
    const file = input.carried?.index === index ? input.carried.file : await fetchPhoto(photo);
    if (file === undefined) {
      missing += 1;
      onPhoto(index + 1);
      continue;
    }
    if (!fitsPack(used, file.size, max))
      return { entries, next: index, carried: { index, file }, missing };
    entries.push({ name: photo.file, file });
    used += packedSize(file.size);
    onPhoto(index + 1);
  }
  return { entries, next: photos.length, carried: undefined, missing };
};
