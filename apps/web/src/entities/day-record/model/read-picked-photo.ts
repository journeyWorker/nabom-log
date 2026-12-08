import { photoErrorName, PhotoUnreadable } from "~/shared/lib/image/index.ts";

export type PickedPhoto = Blob | { readonly source: File; readonly error: PhotoUnreadable };

/** Read the picker provider once; the worker and any retry need only the resulting bytes. */
export async function readPickedPhoto(file: File, signal: AbortSignal): Promise<PickedPhoto> {
  const reader = new FileReader();
  const abort = () => reader.abort();
  const { promise, resolve, reject } = Promise.withResolvers<ArrayBuffer>();
  reader.onload = () => resolve(reader.result as ArrayBuffer);
  reader.onerror = () => reject(reader.error);
  reader.onabort = () => reject(signal.reason);
  signal.addEventListener("abort", abort, { once: true });
  try {
    reader.readAsArrayBuffer(file);
    return new Blob([await promise], { type: file.type });
  } catch (error) {
    return {
      source: file,
      error: new PhotoUnreadable("the picked photo could not be read", "other", {
        stage: "read",
        errorName: photoErrorName(error),
      }),
    };
  } finally {
    signal.removeEventListener("abort", abort);
  }
}
