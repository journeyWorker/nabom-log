/**
 * A write the device's store could not keep (its database is closed or does not answer, or its room is full): the person
 * is told by a toast, and the failure is told to PostHog by name so that a count and a stack say where records stop being
 * kept (`Device Write Failed`, an event of the plan and an exception of PostHog's error tracking).
 */
import { Predicate } from "effect";
import { Event } from "./events.ts";
import { telemetry } from "./telemetry.ts";

/** The device's store was let go with its person (a sign-out, another window): what was asked of it then is no news. */
export const STORE_GONE: ReadonlyArray<string> = ["StoreClosed", "DatabaseClosedError"];

const told = new Set<string>();

/**
 * A failure the app goes on from (a store that does not answer, a request that did not go): the person sees what they
 * did before, and PostHog hears of it once for each kind in a visit. The names in `expected` are no news to the caller.
 */
export const reportHandled = (
  failure: string,
  error: unknown,
  expected: ReadonlyArray<string> = [],
): void => {
  const name =
    Predicate.hasProperty(error, "name") && typeof error.name === "string" ? error.name : "unknown";
  if (expected.includes(name)) return;
  const message =
    Predicate.hasProperty(error, "message") && typeof error.message === "string"
      ? error.message
      : "";
  const kind = `${failure}:${name}:${message}`;
  if (told.has(kind)) return;
  told.add(kind);
  telemetry.exception(error, { failure });
};

/** `operation` is the write that was not kept; the error says why by its name (`StoreSilent`, `StoreClosed`, `QuotaExceededError`). */
export const reportDeviceWriteFailure = (operation: string, error: unknown): void => {
  telemetry.track(Event.DeviceWriteFailed, {
    write_operation: operation,
    error_name: error instanceof Error ? error.name : "unknown",
  });
  telemetry.exception(error, { failure: "device-write", write_operation: operation });
};
