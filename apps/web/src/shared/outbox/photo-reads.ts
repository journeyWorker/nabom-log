/** What a pick of photos is worked on with, and the read of a picked file: the first thing done with it. */
import { photoErrorName, PhotoUnreadable } from "../lib/image/index.ts";
import { reportPhotoFailure } from "../telemetry/index.ts";
import { openStoreOf, type NabomDb, type PhotoFileBytes, type PhotoIntakeRow } from "./db.ts";

/** What one stage of a pick has to work with. */
export interface Stage {
  readonly store: NabomDb;
  readonly owner: string;
  readonly within: number;
  readonly signal: AbortSignal;
}

/** The person is still here, with the store the pick began on. */
export const current = ({ store, owner, signal }: Stage): boolean =>
  !signal.aborted && openStoreOf(owner) === store;

export type DateFields = Omit<PhotoIntakeRow["input"], "id">;

export type PickedRead = { readonly file: PhotoFileBytes } | { readonly error: unknown };

/** A file picked now, whose read has begun. */
export interface PickedFile {
  readonly id: string;
  readonly source: File;
  readonly reading: Promise<PickedRead>;
  /** The lock of its row is held. */
  readonly owned: Promise<void>;
}

/** Read the provider once, synchronously starting the read on the picker event. */
const readFile = async (file: File, signal: AbortSignal): Promise<PhotoFileBytes> => {
  signal.throwIfAborted();
  const reader = new FileReader();
  const { promise, resolve, reject } = Promise.withResolvers<ArrayBuffer>();
  const abort = () => reader.abort();
  reader.onload = () => {
    const { result } = reader;
    // read as an array buffer: a load has no other kind of result
    if (result === null || typeof result === "string") reject(reader.error);
    else resolve(result);
  };
  reader.onerror = () => reject(reader.error);
  reader.onabort = () => reject(signal.reason);
  signal.addEventListener("abort", abort, { once: true });
  try {
    reader.readAsArrayBuffer(file);
    return { data: await promise, type: file.type };
  } finally {
    signal.removeEventListener("abort", abort);
  }
};

/** Starts the read in this event; it ends with the file or with why there is none. */
export const readPicked = (file: File, signal: AbortSignal): Promise<PickedRead> =>
  readFile(file, signal).then(
    (read) => ({ file: read }),
    // failure-policy: told where the photo's place is known, by whoever waits for the read
    (error: unknown) => ({ error }),
  );

export const reportUnread = (error: unknown, source: File): PhotoUnreadable => {
  const unread = new PhotoUnreadable("the picked photo could not be read", "other", {
    stage: "read",
    errorName: photoErrorName(error),
  });
  reportPhotoFailure(unread, source);
  return unread;
};
