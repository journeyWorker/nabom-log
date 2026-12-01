/**
 * A clock for a whole run of the tests, to find what breaks at one hour of the day only (from midnight to six the day
 * the person is in is yesterday's; the calendar's day and the person's day are two days then):
 *
 *   NABOM_TEST_NOW=2026-11-30T01:30:00+09:00 bun run test -- apps/web/test
 *
 * Every test starts at that moment, and the clock goes on from there at the pace of the real one until the test ends:
 * the next test starts at that moment again. A clock that went on from the start of the file would be a minute later in
 * the file's thirteenth test, and the day the person is in changes at six (a file that runs a minute from 05:59 has its
 * later tests in another day than the one its seeds and its constants were made for). It is a setup file of the tests
 * (`vite.config.ts`): with no `NABOM_TEST_NOW` it does nothing at all. What a test makes of time itself
 * (`vi.setSystemTime`, `vi.useFakeTimers` with a `now`) is its own and stays; a `vi.useFakeTimers` with none starts from
 * this clock, not the machine's.
 *
 * The real browser of a test has the same clock (`browser.ts` puts `clockShim` in every page it opens), as the page and the
 * test must agree on what day it is.
 */
import { beforeEach, vi } from "vite-plus/test";

/** The milliseconds this clock is ahead of (or behind) the machine's, for the processes this run starts. */
export const OFFSET_ENV = "NABOM_TEST_OFFSET_MS";

/**
 * The script that puts the clock on a page: `new Date()` and `Date.now()` are shifted by `offset`. A proxy of `Date`, not a
 * class that extends it: what is made is a real `Date` (the libraries that look at a date's own class see no other).
 */
export const clockShim = (offset: number): string =>
  `(() => { const Real = Date; const offset = ${offset}; globalThis.Date = new Proxy(Real, { construct(target, args, newTarget) { return Reflect.construct(target, args.length === 0 ? [Real.now() + offset] : args, newTarget); }, get(target, key, receiver) { return key === "now" ? () => Real.now() + offset : Reflect.get(target, key, receiver); } }); const origin = performance.timeOrigin + offset; Object.defineProperty(performance, "timeOrigin", { get: () => origin, configurable: true }); })();`;

/** When this process began by the machine's own clock (read before the run's clock shifts it). */
const MACHINE_ORIGIN = performance.timeOrigin;

const fixed = process.env["NABOM_TEST_NOW"];
const INSTALLED = Symbol.for("nabom.test-clock");

if (fixed !== undefined && fixed !== "" && Reflect.get(globalThis, INSTALLED) !== true) {
  const target = Date.parse(fixed);
  if (Number.isNaN(target))
    throw new Error(`NABOM_TEST_NOW is a moment like 2026-11-30T01:30:00+09:00, not ${fixed}`);
  // how far this clock is ahead of the machine's: set again as each test starts
  let offset = target - Date.now();
  process.env[OFFSET_ENV] = String(offset);
  const Real = Date;
  Reflect.set(
    globalThis,
    "Date",
    new Proxy(Real, {
      construct: (target, args: Array<unknown>, newTarget) =>
        Reflect.construct(target, args.length === 0 ? [Real.now() + offset] : args, newTarget),
      get: (target, key, receiver) =>
        key === "now" ? () => Real.now() + offset : Reflect.get(target, key, receiver),
    }),
  );
  // the moment the process began is on this clock too (what is read at a moment is asked whether it is after the start)
  Object.defineProperty(performance, "timeOrigin", {
    get: () => MACHINE_ORIGIN + offset,
    configurable: true,
  });
  // each test starts at the moment: the pages the test opens (`browser.ts`) are put on the same clock by the variable
  beforeEach(() => {
    offset = target - Real.now();
    process.env[OFFSET_ENV] = String(offset);
  });
  Reflect.set(globalThis, INSTALLED, true);
  // fake timers that name no moment begin at this clock's, as they would at the machine's
  const fake = vi.useFakeTimers.bind(vi);
  Reflect.set(vi, "useFakeTimers", (config?: Parameters<typeof fake>[0]) =>
    fake({ now: Date.now(), ...config }),
  );
}

/**
 * The pages a test opens from now on are at `moment` (like `2026-11-30T14:00:00+09:00`) until the returned function is
 * called, whatever clock the run has: for a test whose subject is not the hour of the day but that reads one (the day opens
 * on the line of now, which an hour near the day's first or last cannot show as the test says), so it is the same at every
 * hour the tests are run.
 */
export const holdPagesAt = (moment: string): (() => void) => {
  const before = process.env[OFFSET_ENV];
  // the machine's own clock (`Date` is this run's, which is not what a page adds its offset to); whole milliseconds, for the page's `Date.now()` is an integer (a row's id is made from it)
  process.env[OFFSET_ENV] = String(
    Math.round(Date.parse(moment) - (MACHINE_ORIGIN + performance.now())),
  );
  return () => {
    if (before === undefined) delete process.env[OFFSET_ENV];
    else process.env[OFFSET_ENV] = before;
  };
};
