import type { PhotoConflict, PhotoInvalid, PhotoNotFound, PhotoTooLarge } from "@nabom/contract";
import type { StoreFailed } from "@nabom/kernel";
import { Context, type Effect } from "effect";
import type { BlobBody } from "./blobs.ts";

/** A photo as the device sends it: the two JPEGs it made and, when it computed them, their SHA-256 (hex). */
export interface PhotoUpload {
  readonly id: string;
  readonly image: Uint8Array;
  readonly thumbnail: Uint8Array;
  readonly imageSha256?: string;
  readonly thumbnailSha256?: string;
}

export type PhotoVariant = "image" | "thumbnail";

export interface PhotoFilesShape {
  /** Checks and stores the two files of a photo of `owner`. The same photo sent again is the same upload. */
  readonly upload: (
    owner: string,
    file: PhotoUpload,
  ) => Effect.Effect<void, PhotoInvalid | PhotoTooLarge | PhotoConflict | StoreFailed>;
  /**
   * Deletes the files of the uploads that nobody put on a day within a day (ADR 0010 decision 12) and says how many it
   * took. A photo that was on a day and was taken off stays.
   */
  readonly sweepUploads: Effect.Effect<number, StoreFailed>;
  /** The file of a photo of `owner`; another person's photo is not found. */
  readonly open: (
    owner: string,
    id: string,
    variant: PhotoVariant,
  ) => Effect.Effect<BlobBody, PhotoNotFound | StoreFailed>;
}

/** The bytes of photos, which pass the edge as files and not as operations of the port (ADR 0010). */
export class PhotoFiles extends Context.Service<PhotoFiles, PhotoFilesShape>()(
  "@nabom/application/ports/photo-files/PhotoFiles",
) {}
