import { FlateErrorCode } from "fflate";
import { ApiError, NetworkError } from "~/shared/api/index.ts";
import { telemetry } from "~/shared/telemetry/index.ts";

/** A chosen file the browser can no longer read (moved, changed or taken back since it was chosen). */
export const isUnreadableFile = (error: unknown): boolean =>
  error instanceof Error && (error.name === "NotReadableError" || error.name === "NotFoundError");

/** A chosen pack that cannot be opened for what it is: unreadable as above, or not a zip. */
export const isBadPack = (error: unknown): boolean =>
  isUnreadableFile(error) ||
  (error instanceof Error && "code" in error && error.code === FlateErrorCode.InvalidZipData);

/** A request that failed is told by name, except for no connection and a refusal of the request (a 4xx). */
export const reportRequestFailure = (failure: string, error: unknown): void => {
  if (error instanceof NetworkError) return;
  if (error instanceof ApiError && error.status < 500) return;
  telemetry.exception(error, { failure });
};
