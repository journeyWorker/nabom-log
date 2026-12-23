import { upload } from "../api/call.ts";
import { ApiError, endsSession, NetworkError, UNSUPPORTED_CODE } from "../api/errors.ts";
import { photoForm } from "../api/files.ts";
import { PHOTO_UPLOAD_PATH } from "../api/operations-record.ts";
import { reportPhotoFailure } from "../telemetry/index.ts";
import { openStoreOf, type PhotoRow } from "./db.ts";
import { failedOnWay } from "./photo-batches.ts";
import {
  askedAgain,
  clearProgress,
  noteProgress,
  noteUploadFailed,
  noteUploadRefused,
} from "./photo-progress.ts";
import { photoBlob } from "./photos.ts";

const stopsEveryWrite = (error: unknown): boolean =>
  error instanceof ApiError && (endsSession(error.code) || error.code === UNSUPPORTED_CODE);

// Keep the ring shy of full until the server has also applied the attach.
const BYTES_SHARE = 0.95;

/**
 * The photo is not on its way any more, whether its files or its attach stopped, or the line stopped before it came to it
 * again: its tile says so. With no connection it only waits, and the tile reads that from the browser; so it does when
 * what stopped is not the photo's (the login ended, the app is out of date).
 */
export const notePhotoStopped = (id: string, error: unknown): void => {
  clearProgress(id);
  // asked for again since that try: the next one answers
  if (askedAgain(id)) return;
  if (error instanceof NetworkError ? !navigator.onLine : stopsEveryWrite(error)) return;
  if (error instanceof NetworkError || (error instanceof ApiError && error.retryable))
    noteUploadFailed(id);
  else noteUploadRefused(id, error instanceof ApiError ? error : undefined);
  failedOnWay(id);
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
