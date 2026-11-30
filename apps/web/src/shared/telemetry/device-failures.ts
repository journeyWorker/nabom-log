/**
 * A write the device's store could not keep (its database is closed or does not answer, or its room is full): the person
 * is told by a toast, and the failure is told to PostHog by name so that a count and a stack say where records stop being
 * kept (`Device Write Failed`, an event of the plan and an exception of PostHog's error tracking).
 */
import { Event } from "./events.ts";
import { telemetry } from "./telemetry.ts";

/** `operation` is the write that was not kept; the error says why by its name (`StoreSilent`, `StoreClosed`, `QuotaExceededError`). */
export const reportDeviceWriteFailure = (operation: string, error: unknown): void => {
  telemetry.track(Event.DeviceWriteFailed, {
    write_operation: operation,
    error_name: error instanceof Error ? error.name : "unknown",
  });
  telemetry.exception(error, { failure: "device-write", write_operation: operation });
};
