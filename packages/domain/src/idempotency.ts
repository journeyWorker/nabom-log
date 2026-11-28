import { keyMillis } from "@nabom/kernel";

const DAY_MS = 24 * 60 * 60 * 1000;

/** How long a command's record is kept after it commits. */
export const RECORD_RETENTION_DAYS = 90;

/**
 * A key older than this, with no record left, is not run again. A day less than the retention, because a key made on a
 * clock that is a day ahead looks a day younger than it is: after the record is gone, a retry of it must not look
 * young enough to run again.
 */
export const KEY_EXPIRY_DAYS = RECORD_RETENTION_DAYS - 1;

/** A key made this far ahead of the server's clock is refused; the same day as the difference of the two limits above. */
export const KEY_AHEAD_LIMIT_MS = DAY_MS;

export type KeyVerdict = "ok" | "ahead" | "expired";

/**
 * Judges a key by its time alone, at `nowMs`. `ahead`: made more than a day in the future, wherever it is. `expired`: older
 * than {@link KEY_EXPIRY_DAYS}; it matters only when the command has no record, because while a record exists even an
 * old key gets the stored result.
 */
export const judgeKey = (key: string, nowMs: number): KeyVerdict => {
  const made = keyMillis(key);
  if (made > nowMs + KEY_AHEAD_LIMIT_MS) return "ahead";
  if (made < nowMs - KEY_EXPIRY_DAYS * DAY_MS) return "expired";
  return "ok";
};
