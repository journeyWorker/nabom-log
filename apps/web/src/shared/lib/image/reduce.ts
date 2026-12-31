/**
 * A photo as it leaves the device: two JPEGs the browser draws again from the pixels (a long side of 2048 px and a
 * thumbnail of 512 px), so nothing of the original file comes with them (no place, no device, no time: ADR 0010). The work
 * is done by a worker made for each photo (`reduce.worker.ts`), which is ended when the photo is done, or when it has had
 * `REDUCE_TIMEOUT_MS` and is not: a photo that is too much for the device does not hold the page or its memory.
 */
import { Duration } from "effect";
import { afterDelay } from "../../runtime/index.ts";
import { photoErrorName, PhotoUnreadable } from "./jpeg.ts";
import type { ReduceReply, ReduceRequest } from "./reduce.worker.ts";

export interface ReducedPhoto {
  readonly image: Blob;
  readonly thumbnail: Blob;
}

const REDUCE_TIMEOUT = /*#__PURE__*/ Duration.seconds(40);
/** The longest a photo is given to be made small: past it the worker is ended, the person is told, and the rest of the photos go on. */
export const REDUCE_TIMEOUT_MS = /*#__PURE__*/ Duration.toMillis(REDUCE_TIMEOUT);

/**
 * The two JPEGs of a picked file. A file that is not a picture, that is too large, or that cannot be made small enough, is `PhotoUnreadable` (with its `why`).
 * When `signal` is aborted the worker is ended at once and the promise is rejected with the signal's reason: the person has gone on, and the photo is not wanted.
 */
export const reducePhoto = (file: Blob, signal?: AbortSignal): Promise<ReducedPhoto> => {
  if (signal?.aborted === true) return Promise.reject(signal.reason);
  const { promise, resolve, reject } = Promise.withResolvers<ReducedPhoto>();
  let worker: Worker;
  try {
    worker = new Worker(new URL("./reduce.worker.ts", import.meta.url), { type: "module" });
  } catch (error) {
    return Promise.reject(
      new PhotoUnreadable("the photo worker did not start", "other", {
        stage: "worker",
        errorName: photoErrorName(error),
      }),
    );
  }
  const stopTimer = afterDelay(REDUCE_TIMEOUT, () =>
    reject(
      new PhotoUnreadable("the photo took too long to make small", "size", {
        stage: "timeout",
        errorName: "TimeoutError",
      }),
    ),
  );
  worker.onmessage = (event: MessageEvent<ReduceReply>) => {
    const reply = event.data;
    if (reply.ok) resolve({ image: reply.image, thumbnail: reply.thumbnail });
    else reject(new PhotoUnreadable("the photo could not be made small", reply.why, reply.failure));
  };
  worker.onerror = (event) => {
    event.preventDefault();
    reject(
      new PhotoUnreadable("the photo worker failed", "other", {
        stage: "worker",
        errorName: event.error === null ? "WorkerError" : photoErrorName(event.error),
      }),
    );
  };
  const stop = (): void => reject(signal?.reason);
  signal?.addEventListener("abort", stop, { once: true });
  worker.postMessage({ file } satisfies ReduceRequest);
  return promise.finally(() => {
    stopTimer();
    signal?.removeEventListener("abort", stop);
    worker.terminate();
  });
};
