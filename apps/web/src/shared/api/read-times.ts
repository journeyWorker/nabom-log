/**
 * How long the reads of a month or a day are held and trusted. A write the server applied marks the reads it touches out
 * of date and the screens that show them read again (`shared/sync/touched.ts`), so a read need not be asked again just
 * because time passed: a month is fresh for two minutes (a calendar that scrolls back to it does not ask again), and one
 * nobody has open is dropped from memory after half an hour (what the device keeps for a closed app is its own rule).
 */
export const MONTH_FRESH_MS = 2 * 60 * 1000;
export const MONTH_GC_MS = 30 * 60 * 1000;
