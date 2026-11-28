/**
 * Two things every request of the app shares with the session, which `shared/api` cannot do itself (it knows neither
 * the query client nor the router nor the device's marks); `app/` registers them once:
 *
 * - the gate: what must be done before a request leaves. A sign-out that could not reach the server is finished first
 *   (`auth/device.ts`), and while it cannot be, nothing is sent (the gate throws a `NetworkError`).
 * - the end: the server says the login is over (401) or the invite is gone (403). It is heard once, by whoever asked,
 *   whether a read, a write or the question of who is signed in; the device lets go of what was read for the person.
 */
import { ApiError, endsSession } from "./errors.ts";

let gate: (() => Promise<void>) | undefined;
let ended: ((code: string) => void) | undefined;

/** Registers what runs before each request; returns the way to take it back. */
export const gateRequests = (next: () => Promise<void>): (() => void) => {
  gate = next;
  return () => {
    if (gate === next) gate = undefined;
  };
};

/** Registers what happens when the session is over; returns the way to take it back. */
export const onSessionEnd = (next: (code: string) => void): (() => void) => {
  ended = next;
  return () => {
    if (ended === next) ended = undefined;
  };
};

export const beforeRequest = async (): Promise<void> => {
  await gate?.();
};

export const reportFailure = (error: ApiError): void => {
  if (endsSession(error.code)) ended?.(error.code);
};
