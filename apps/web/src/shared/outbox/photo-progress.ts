import { useSyncExternalStore } from "react";

/**
 * How much of each photo's files has gone up (0 to 1), for the photos that are being sent right now in this window: the
 * tile of a photo that has not gone up yet shows it. A photo that is not being sent (it waits its turn, or no window is
 * sending it) has none, and its tile says only that it waits. It is for what the person sees and decides nothing.
 */
const sent = new Map<string, number>();
const listeners = new Set<() => void>();

const changed = (): void => {
  for (const listener of listeners) listener();
};

export const noteProgress = (id: string, fraction: number): void => {
  // a try is on its way: whatever the person asked for this photo is being done
  asked.delete(id);
  sent.set(id, Math.min(1, Math.max(0, fraction)));
  changed();
};

export const clearProgress = (id: string): void => {
  if (sent.delete(id)) changed();
};

const subscribe = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** How much of the photo has gone up, or `undefined` while it is not being sent. */
export const usePhotoProgress = (id: string): number | undefined =>
  useSyncExternalStore(
    subscribe,
    () => sent.get(id),
    () => undefined,
  );

/**
 * Photos that did not go up. `failed`: the server answered with a failure that is worth another try, or the connection
 * broke while the browser says it is online; it waits to be tried again, and the day says so in words, once, with
 * `다시 해보기`. A photo is told of once per wait: the tries that follow on their own do not bring the words back after
 * they were closed (`dismissed`), and a try the person asked for starts over. `refused`: another try would not help; it
 * is told of among the refused records once its row is set apart, and until then only its tile says it. It is for what
 * the person sees and decides nothing.
 */
const failures = new Map<string, "failed" | "dismissed" | "refused">();
let failureVersion = 0;

/**
 * The photos the person asked to send again that no try has started for since. A flush that is running may be past such a
 * photo, or hold the answer of the try before the press: that answer is not told again, and the flush goes once more.
 */
const asked = new Set<string>();

export const askedAgain = (id: string): boolean => asked.has(id);
export const anyAskedAgain = (): boolean => asked.size > 0;
/** A flush that starts now answers every press made before it. */
export const forgetAsked = (): void => asked.clear();

const failureChanged = (): void => {
  failureVersion += 1;
  changed();
};

export const noteUploadFailed = (id: string): void => {
  if (failures.get(id) === "failed" || failures.get(id) === "dismissed") return;
  failures.set(id, "failed");
  failureChanged();
};

export const noteUploadRefused = (id: string): void => {
  if (failures.has(id)) return;
  failures.set(id, "refused");
  failureChanged();
};

/** The photo is on the day or waits no more: it has no failure to tell of. */
export const forgetUploadFailed = (id: string): void => {
  asked.delete(id);
  if (failures.delete(id)) failureChanged();
};

/** The person asked for the photo again: it has no failure to tell of until a new try says so. */
export const clearUploadFailed = (id: string): void => {
  asked.add(id);
  if (failures.delete(id)) failureChanged();
};

/** The person closed the words: they are not said again for these photos until they go up or are tried again. */
export const dismissUploadFailed = (ids: ReadonlyArray<string>): void => {
  let touched = false;
  for (const id of ids)
    if (failures.get(id) === "failed") {
      failures.set(id, "dismissed");
      touched = true;
    }
  if (touched) failureChanged();
};

/** Of `ids`, the photos whose upload failed and that the person has not closed the words of. */
export const useUploadFailed = (ids: ReadonlyArray<string>): ReadonlyArray<string> => {
  useSyncExternalStore(
    subscribe,
    () => failureVersion,
    () => 0,
  );
  return ids.filter((id) => failures.get(id) === "failed");
};

/** Of `ids`, the photos whose upload failed and has not gone up since, whether the person closed the words or not. */
export const useUploadsFailing = (ids: ReadonlyArray<string>): ReadonlyArray<string> => {
  useSyncExternalStore(
    subscribe,
    () => failureVersion,
    () => 0,
  );
  return ids.filter((id) => failures.has(id));
};
