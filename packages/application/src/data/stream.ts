/**
 * One stream of the bytes of several, one after the other: text, or a file's stream. A bundle is made of files in the
 * private store (its head, its chunks of events, its tail) and is received as one, without the Worker holding it whole.
 */
export type Part = string | ReadableStream<Uint8Array>;

const encoder = new TextEncoder();

export const concatParts = (parts: ReadonlyArray<Part>): ReadableStream<Uint8Array> => {
  let at = 0;
  let reader: ReadableStreamDefaultReader<Uint8Array> | undefined;
  const step = (controller: ReadableStreamDefaultController<Uint8Array>): Promise<void> => {
    if (reader === undefined) {
      const part = parts[at];
      if (part === undefined) {
        controller.close();
        return Promise.resolve();
      }
      at += 1;
      if (typeof part === "string") {
        controller.enqueue(encoder.encode(part));
        return Promise.resolve();
      }
      reader = part.getReader();
    }
    return reader.read().then((next) => {
      if (next.done) {
        reader = undefined;
        return step(controller);
      }
      controller.enqueue(next.value);
      return undefined;
    });
  };
  return new ReadableStream<Uint8Array>({
    pull: step,
    cancel: () => reader?.cancel() ?? Promise.resolve(),
  });
};
