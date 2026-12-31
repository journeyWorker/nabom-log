/**
 * How long the reads of a month or a day are held and trusted. A write the server applied marks the reads it touches out
 * of date and the screens that show them read again (`shared/sync/touched.ts`), so a read need not be asked again just
 * because time passed: a month is fresh for two minutes (a calendar that scrolls back to it does not ask again), and one
 * nobody has open is dropped from memory after half an hour (what the device keeps for a closed app is its own rule).
 */
import { Duration } from "effect";

const MONTH_FRESH = Duration.minutes(2);
const MONTH_GC = Duration.minutes(30);

export const MONTH_FRESH_MS = Duration.toMillis(MONTH_FRESH);
export const MONTH_GC_MS = Duration.toMillis(MONTH_GC);
