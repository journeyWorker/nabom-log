/**
 * Two things every request of the app shares with the session, which `shared/api` cannot do itself (it knows neither
 * the query client nor the router nor the device's marks); `app/` registers them once:
 *
 * - the gate: what must be done before a request leaves. A sign-out that could not reach the server is finished first
 *   (`auth/device.ts`), and while it cannot be, nothing is sent (the gate throws a `NetworkError`).
 * - the turning away: the server says this build is too old for it (422 `CLIENT_UNSUPPORTED`). Heard by whoever asked; the
 *   app fetches the new build and is drawn again (`pwa/auto-update.ts`).
 * - the end: the server says the login is over (401) or the invite is gone (403). Every request that is answered so tells
 *   of it, whether a read, a write or the question of who is signed in; `app/` acts on it once, lets go of what was read
 *   for the person, and from then on the gate answers every request with that refusal.
 */
import { Effect } from "effect";
import { runBrowser, tryPromise } from "../runtime/index.ts";
import { ApiError, endsSession, UNSUPPORTED_CODE } from "./errors.ts";

let gate: (() => Promise<void>) | undefined;
let ended: ((refusal: ApiError) => void) | undefined;
let turnedAway: (() => void) | undefined;

/** Registers what runs before each request; returns the way to take it back. */
export const gateRequests = (next: () => Promise<void>): (() => void) => {
  gate = next;
  return () => {
    if (gate === next) gate = undefined;
  };
};

/** Registers what happens when the session is over; returns the way to take it back. */
export const onSessionEnd = (next: (refusal: ApiError) => void): (() => void) => {
  ended = next;
  return () => {
    if (ended === next) ended = undefined;
  };
};

/** Registers what happens when the server turns this build away as too old (`CLIENT_UNSUPPORTED`); returns the way to take it back. */
export const onUnsupported = (next: () => void): (() => void) => {
  turnedAway = next;
  return () => {
    if (turnedAway === next) turnedAway = undefined;
  };
};

export const beforeRequest = (): Promise<void> => {
  const current = gate;
  if (current === undefined) return runBrowser(Effect.void);
  return runBrowser(
    tryPromise(() => current()).pipe(
      Effect.catchTag("BrowserOperationError", ({ cause }) => Effect.die(cause)),
    ),
  );
};

export const reportFailure = (error: ApiError): void => {
  if (endsSession(error.code)) ended?.(error);
  else if (error.code === UNSUPPORTED_CODE) turnedAway?.();
};
