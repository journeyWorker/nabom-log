import { upload } from "../api/call.ts";
import { ApiError, NetworkError } from "../api/errors.ts";
import { photoForm } from "../api/files.ts";
import { PHOTO_UPLOAD_PATH } from "../api/operations-record.ts";
import { reportPhotoFailure } from "../telemetry/index.ts";
import { openStoreOf, type PhotoRow } from "./db.ts";
import {
  askedAgain,
  clearProgress,
  noteProgress,
  noteUploadFailed,
  noteUploadRefused,
} from "./photo-progress.ts";
import { photoBlob } from "./photos.ts";

// Keep the ring shy of full until the server has also applied the attach.
const BYTES_SHARE = 0.95;

/** The photo is not on its way any more, whether its files or its attach stopped, or the line stopped before it: its tile says so. With no connection it only waits, and the tile reads that from the browser. */
export const notePhotoStopped = (id: string, error: unknown): void => {
  clearProgress(id);
  // asked for again since that try: the next one answers
  if (askedAgain(id)) return;
  if (
    error instanceof NetworkError ? navigator.onLine : error instanceof ApiError && error.retryable
  )
    noteUploadFailed(id);
  else if (!(error instanceof NetworkError)) noteUploadRefused(id);
};

export const transferPhoto = async (photo: PhotoRow): Promise<void> => {
  noteProgress(photo.id, 0);
  try {
    const form = await photoForm(photo.id, {
      image: photoBlob(photo.image),
      thumbnail: photoBlob(photo.thumbnail),
    });
    await upload(
      PHOTO_UPLOAD_PATH,
      form,
      (fraction) => noteProgress(photo.id, fraction * BYTES_SHARE),
      undefined,
      () => openStoreOf(photo.owner) !== undefined,
    );
  } catch (error) {
    if (openStoreOf(photo.owner) === undefined) throw error;
    reportPhotoFailure(error);
    // said now: the photos sent beside it may be on their way for a while yet
    notePhotoStopped(photo.id, error);
    throw error;
  }
};
