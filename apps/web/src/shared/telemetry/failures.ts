/**
 * The failures the app tells PostHog about by name, besides the ones it finds on its own (an exception nobody caught):
 * a photo that could not be made small or could not go up, a read that failed for another reason than no connection, an
 * update of the app that failed. Each is an event of the plan and an exception of PostHog's error tracking, so a count and
 * a stack are one click apart.
 */
import { ApiError, NetworkError } from "../api/errors.ts";
import { PhotoUnreadable } from "../lib/image/jpeg.ts";
import { Event } from "./events.ts";
import { telemetry } from "./telemetry.ts";

/** What a failure says of itself without a word of what was being done: the server's code or `network`, its status and the id of its log line. */
export const failureOf = (error: unknown) =>
  error instanceof ApiError
    ? { error_code: error.code, http_status: error.status, server_request_id: error.requestId }
    : { error_code: error instanceof NetworkError ? "network" : "client" };

/** A photo that did not become two small JPEGs, or did not go up: which of the two the error says. */
export const reportPhotoFailure = (error: unknown): void => {
  if (error instanceof NetworkError) {
    // a device with no connection fails every upload it tries: only a failure while the browser says it is online is news
    if (navigator.onLine) telemetry.track(Event.PhotoUploadFailed, failureOf(error));
    return;
  }
  if (error instanceof ApiError) {
    // the same id is already there: the photo went up before, which is no failure
    if (error.code === "PHOTO_CONFLICT") return;
    telemetry.track(Event.PhotoUploadFailed, failureOf(error));
  } else
    telemetry.track(Event.PhotoReduceFailed, {
      error_name: error instanceof Error ? error.name : "unknown",
      // the same three the banner tells the person: a format the device cannot open, a size or a time, what else
      failure_reason: error instanceof PhotoUnreadable ? error.why : "other",
    });
  telemetry.exception(error, { failure: "photo" });
};

/** A read the server answered with a failure, or that broke on the device: not one that waited for a connection. */
export const reportReadFailure = (queryName: string, error: unknown): void => {
  if (error instanceof NetworkError) return;
  // a refusal the person's session ends on (401, 403) is `User Session Ended`
  if (error instanceof ApiError && error.status < 500) return;
  telemetry.track(Event.ReadRefreshFailed, { ...failureOf(error), query_name: queryName });
  telemetry.exception(error, { failure: "read", query_name: queryName });
};
