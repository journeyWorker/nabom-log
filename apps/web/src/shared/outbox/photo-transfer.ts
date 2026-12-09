import { upload } from "../api/call.ts";
import { ApiError, NetworkError } from "../api/errors.ts";
import { photoForm } from "../api/files.ts";
import { PHOTO_UPLOAD_PATH } from "../api/operations-record.ts";
import { reportPhotoFailure } from "../telemetry/index.ts";
import { openStoreOf, type PhotoRow } from "./db.ts";
import { clearUploadFailed, noteProgress, noteUploadFailed } from "./photo-progress.ts";
import { photoBlob } from "./photos.ts";

// Keep the ring shy of full until the server has also applied the attach.
const BYTES_SHARE = 0.95;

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
    clearUploadFailed(photo.id);
  } catch (error) {
    if (openStoreOf(photo.owner) === undefined) throw error;
    reportPhotoFailure(error);
    if (
      (error instanceof ApiError && error.retryable) ||
      (error instanceof NetworkError && navigator.onLine)
    ) {
      noteUploadFailed(photo.id);
    }
    throw error;
  }
};
