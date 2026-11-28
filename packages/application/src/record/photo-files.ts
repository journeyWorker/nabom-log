import { PhotoConflict, PhotoInvalid, PhotoNotFound, PhotoTooLarge } from "@nabom/contract";
import { checkJpeg, PHOTO_MAX_BYTES, THUMBNAIL_MAX_BYTES } from "@nabom/domain";
import { Clock, Effect, Layer } from "effect";
import { sha256Hex as sha256Of } from "../hash.ts";
import { Blobs } from "../ports/blobs.ts";
import { PhotoFiles, type PhotoVariant } from "../ports/photo-files.ts";
import { RecordStore } from "../ports/record-store.ts";

/** How long an upload may wait to be put on a day before it is taken away. */
export const UNATTACHED_MS = 24 * 60 * 60 * 1000;
/** The most uploads one sweep takes, so it stays inside what a scheduled run may do. */
const SWEEP_BATCH = 100;

/** Where a photo's file is kept: under its owner, so one person's key is never another's. */
export const photoKey = (owner: string, id: string, variant: PhotoVariant): string =>
  `u/${owner}/p/${id}/${variant}.jpg`;

const check = (name: string, bytes: Uint8Array, max: number) => {
  if (bytes.length > max)
    return new PhotoTooLarge({ message: `the ${name} is larger than ${max} bytes` });
  const verdict = checkJpeg(bytes);
  if (verdict === "not-jpeg") return new PhotoInvalid({ message: `the ${name} is not a JPEG` });
  if (verdict === "has-metadata")
    return new PhotoInvalid({
      message: `the ${name} carries metadata (Exif, XMP or IPTC): re-encode it on the device`,
    });
  return undefined;
};

/**
 * The photos' files: a file is checked by its bytes (a JPEG, with no Exif, XMP or IPTC, within the size) and kept in a
 * private store under its owner. The server never re-encodes: that is the device's work (ADR 0010).
 */
export const PhotoFilesService: Layer.Layer<PhotoFiles, never, RecordStore | Blobs> = Layer.effect(
  PhotoFiles,
  Effect.gen(function* () {
    const store = yield* RecordStore;
    const blobs = yield* Blobs;

    return PhotoFiles.of({
      upload: Effect.fn("PhotoFiles.upload")(function* (owner, file) {
        const refused =
          check("image", file.image, PHOTO_MAX_BYTES) ??
          check("thumbnail", file.thumbnail, THUMBNAIL_MAX_BYTES);
        if (refused !== undefined) return yield* refused;
        const imageSha256 = yield* sha256Of(file.image);
        const thumbnailSha256 = yield* sha256Of(file.thumbnail);
        if (
          (file.imageSha256 !== undefined && file.imageSha256.toLowerCase() !== imageSha256) ||
          (file.thumbnailSha256 !== undefined &&
            file.thumbnailSha256.toLowerCase() !== thumbnailSha256)
        )
          return yield* new PhotoInvalid({
            message: "the SHA-256 sent is not the file's: it broke on the way",
          });
        const known = yield* store.findUpload(owner, file.id);
        if (known !== undefined) {
          if (known.imageSha256 === imageSha256 && known.thumbnailSha256 === thumbnailSha256)
            return;
          return yield* new PhotoConflict({
            message: "a different file was already uploaded under this id",
          });
        }
        yield* blobs.put(photoKey(owner, file.id, "image"), file.image, {
          sha256: imageSha256,
          contentType: "image/jpeg",
        });
        yield* blobs.put(photoKey(owner, file.id, "thumbnail"), file.thumbnail, {
          sha256: thumbnailSha256,
          contentType: "image/jpeg",
        });
        yield* store.saveUpload(owner, {
          id: file.id,
          size: file.image.length,
          thumbnailSize: file.thumbnail.length,
          imageSha256,
          thumbnailSha256,
          uploadedAt: yield* Clock.currentTimeMillis,
        });
      }),
      sweepUploads: Effect.gen(function* () {
        const now = yield* Clock.currentTimeMillis;
        const stale = yield* store.staleUploads(now - UNATTACHED_MS, SWEEP_BATCH);
        for (const upload of stale) {
          yield* blobs.delete(photoKey(upload.owner, upload.id, "image"));
          yield* blobs.delete(photoKey(upload.owner, upload.id, "thumbnail"));
          yield* store.deleteUpload(upload.owner, upload.id);
        }
        return stale.length;
      }),
      open: Effect.fn("PhotoFiles.open")(function* (owner, id, variant) {
        const known = yield* store.findUpload(owner, id);
        if (known === undefined)
          return yield* new PhotoNotFound({ message: `you have uploaded no photo ${id}` });
        const found = yield* blobs.get(photoKey(owner, id, variant));
        if (found === undefined)
          return yield* new PhotoNotFound({ message: `the file of photo ${id} is gone` });
        return found;
      }),
    });
  }),
);
