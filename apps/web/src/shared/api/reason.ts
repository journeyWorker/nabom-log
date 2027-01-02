import type { Say } from "../i18n/index.ts";
import { ApiError, endsSession, NetworkError } from "./errors.ts";

/**
 * The words for why a request did not go: `own` has them by the refusal's code, with `network` for a request that got no
 * answer and `signedOut` for a login that ended; what it has no words for is `fallback`.
 */
export const reasonOf = (
  error: unknown,
  own: Readonly<Record<string, Say>>,
  fallback: Say,
): Say => {
  if (error instanceof NetworkError) return own["network"] ?? fallback;
  if (error instanceof ApiError) {
    if (endsSession(error.code)) return own["signedOut"] ?? fallback;
    return own[error.code] ?? fallback;
  }
  return fallback;
};
