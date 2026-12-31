/**
 * The days a repeat makes, for the repeats the screens draw before the server's answer has them (`overlay.ts`); the
 * server makes the days of every other. The library that counts them is a tenth of the app's code and most opens have no
 * use for it, so it comes in a file of its own, after the first screen is drawn (`main.tsx`). When such a repeat
 * is there as the app opens, it comes before the first screen (`repeatDaysFor`), so no row of the repeat arrives after
 * the page. The file is kept on the device with the rest of the app's (the worker's precache), with no connection too.
 */
import { Duration, Effect } from "effect";
import { useSyncExternalStore } from "react";
import type { expandRrule } from "@nabom/domain/expand";
import type { OutboxRow } from "~/shared/outbox/index.ts";
import { loadSpare } from "~/shared/pwa/index.ts";
import { runBrowser, tryPromise } from "~/shared/runtime/index.ts";

/** The writes that make a repeat. */
const MAKES_REPEAT: ReadonlySet<string> = new Set(["plan-series.create", "plan-items.repeat"]);

const REPEAT_DAYS_WAIT = Duration.seconds(3);

/** How long a screen waits for the library, as it does for the device's rows (`warmDeviceRows`): a request that hangs does not hold it for longer. */
export const REPEAT_DAYS_WAIT_MS = Duration.toMillis(REPEAT_DAYS_WAIT);

let expand: typeof expandRrule | undefined;
let coming: Promise<void> | undefined;
/** Over when `coming` is, or when a screen has waited for it long enough. */
let waited: Promise<void> | undefined;
const events = new EventTarget();

const load = (): Promise<void> =>
  runBrowser(
    Effect.gen(function* () {
      ({ expandRrule: expand } = yield* tryPromise(() =>
        loadSpare(() => import("@nabom/domain/expand")),
      ));
      events.dispatchEvent(new Event("change"));
    }).pipe(
      Effect.catchTag("BrowserOperationError", ({ cause }) => {
        // the next one who needs it asks again
        coming = undefined;
        waited = undefined;
        return Effect.die(cause);
      }),
    ),
  );

/** Loads the library, once; one that could not be had is asked for again the next time. */
export const loadRepeatDays = (): Promise<void> => (coming ??= load());

const waitForIt = (): Promise<void> =>
  runBrowser(
    tryPromise(loadRepeatDays).pipe(
      // failure-policy: without the library a repeat is drawn on the day it starts, and the server's answer brings the others
      Effect.ignore({ log: "Warn", message: "repeat-days library load failed" }),
      Effect.timeoutOption(REPEAT_DAYS_WAIT),
      Effect.asVoid,
    ),
  );

/** Ready once the days of every repeat among `rows` can be drawn: at once when none of them makes one. It never fails, and ends within `REPEAT_DAYS_WAIT_MS`. */
export const repeatDaysFor = (rows: ReadonlyArray<OutboxRow>): Promise<void> => {
  if (expand === undefined && rows.some((row) => MAKES_REPEAT.has(row.operation)))
    return (waited ??= waitForIt());
  return Promise.resolve();
};

export type RepeatDays = typeof expandRrule;

const startAlone: RepeatDays = (_rrule, start, from, to) =>
  start >= from && start <= to ? [start] : [];

const daysNow = (): RepeatDays => expand ?? startAlone;

/**
 * The days a rule makes between `from` and `to`. Before the library has come it is the day the repeat starts on, which
 * is always its first (`useRepeatDays` gives the screen the library's once it has).
 */
export const repeatDays: RepeatDays = (rrule, start, from, to) => daysNow()(rrule, start, from, to);

const subscribe = (listener: () => void): (() => void) => {
  events.addEventListener("change", listener);
  return () => events.removeEventListener("change", listener);
};

/** `repeatDays` as it is now, another function once the library has come: a screen that draws repeats draws them again then. */
export const useRepeatDays = (): RepeatDays => useSyncExternalStore(subscribe, daysNow, daysNow);
