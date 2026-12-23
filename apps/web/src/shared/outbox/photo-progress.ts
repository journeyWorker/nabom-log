import type { ApiError } from "../api/errors.ts";

/**
 * How much of each photo's files has gone up (0 to 1), for the photos that are being sent right now in this window: the
 * tile of a photo that has not gone up yet shows it. A photo that is not being sent (it waits its turn, or no window is
 * sending it) has none, and its tile says only that it waits. It is for what the person sees and decides nothing.
 */
const sent = new Map<string, number>();
/* the photos this window has tried to send: one that never was is not said to have failed */
const tried = new Set<string>();
const listeners = new Set<() => void>();

const changed = (): void => {
  for (const listener of listeners) listener();
};

export const noteProgress = (id: string, fraction: number): void => {
  // a try is on its way: whatever the person asked for this photo is being done
  asked.delete(id);
  tried.add(id);
  sent.set(id, Math.min(1, Math.max(0, fraction)));
  changed();
};

export const clearProgress = (id: string): void => {
  if (sent.delete(id)) changed();
};

/** This window has sent the photo's files, or begun to, since the page opened. */
export const wasTried = (id: string): boolean => tried.has(id);

/** `listener` is told as the files of a photo go up and as a photo fails or is asked for again. */
export const onUploads = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** How much of the photo has gone up in whole percents (0 to 1), or `undefined` while it is not being sent. */
export const progressOf = (id: string): number | undefined => {
  const fraction = sent.get(id);
  return fraction === undefined ? undefined : Math.floor(fraction * 100) / 100;
};

/**
 * A photo that did not go up. `failed`: the server answered with a failure that is worth another try, or the connection
 * broke while the browser says it is online; it is tried again on its own, and stays failed until it goes up or the
 * person asks for it. `refused`: another try would not help; its row is set apart among the refused ones in its turn, and
 * until then `refusal` is what the server said (none: this device could not send it). It is this window's alone, for
 * what the person sees, and decides nothing.
 */
export type UploadFailure =
  | { readonly kind: "failed" }
  | { readonly kind: "refused"; readonly refusal: ApiError | undefined };

const failures = new Map<string, UploadFailure>();

/**
 * The photos the person asked to send again that no try has started for since. A flush that is running may be past such a
 * photo, or hold the answer of the try before the press: that answer is not told again, and the flush goes once more.
 */
const asked = new Set<string>();

export const askedAgain = (id: string): boolean => asked.has(id);
export const anyAskedAgain = (): boolean => asked.size > 0;
/** A flush that starts now answers every press made before it. */
export const forgetAsked = (): void => asked.clear();

export const uploadFailureOf = (id: string): UploadFailure | undefined => failures.get(id);

export const noteUploadFailed = (id: string): void => {
  if (failures.get(id)?.kind === "failed") return;
  failures.set(id, { kind: "failed" });
  changed();
};

export const noteUploadRefused = (id: string, refusal: ApiError | undefined): void => {
  if (failures.has(id)) return;
  failures.set(id, { kind: "refused", refusal });
  changed();
};

/** The photo is on the day or waits no more: it has no failure to tell of. */
export const forgetUploadFailed = (id: string): void => {
  asked.delete(id);
  tried.delete(id);
  passed.delete(id);
  if (failures.delete(id)) changed();
};

/* the photos that could not be taken, in the order of their last try */
const passed = new Map<string, number>();
let turns = 0;

/** The photo could not be taken now: the ones not tried since it go before it. One asked for again keeps its turn. */
export const passOver = (id: string): void => {
  if (asked.has(id)) return;
  turns += 1;
  passed.set(id, turns);
};

/** Where the photo stands among the ones to be tried: 0 for one that was never passed over, then by its last try. */
export const turnOf = (id: string): number => passed.get(id) ?? 0;

/** The connection has gone: the photos that failed wait for it as the others do, and fail anew only when a try after it does. */
export const forgetFailedSends = (): void => {
  const before = failures.size;
  for (const [id, failure] of failures) if (failure.kind === "failed") failures.delete(id);
  if (failures.size !== before) changed();
};

/** The person asked for the photo again: it has no failure to tell of until a new try says so. */
export const clearUploadFailed = (id: string): void => {
  asked.add(id);
  passed.delete(id);
  if (failures.delete(id)) changed();
};
