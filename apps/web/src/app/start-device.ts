import { Duration, Effect } from "effect";
import { bringLineDraftsAhead } from "~/shared/outbox/index.ts";
import { runBrowser, tryPromise } from "~/shared/runtime/index.ts";
import { openDevice } from "./open-device.ts";
import { restoreQueryCache } from "./query-client.ts";

const STORE_WAIT = Duration.seconds(4);

/**
 * How long the app waits for what it asks of the device's store before the first screen (the old database's move, the
 * store of the last person, the copy of the last reads). Past it the screen is drawn without waiting and says why.
 * IndexedDB has no answer in the time a person waits when something holds it (a tab of an older build, a browser that
 * is slow to wake its storage), and a screen that waits on it is a blank page with nothing to read and nothing to press.
 */
export const STORE_WAIT_MS = Duration.toMillis(STORE_WAIT);

/** `held`: something on the device kept the store from being used as the app opened, and the screen says so. */
export type DeviceStart = "ready" | "held";

/**
 * What `main.tsx` does with the device before it draws the first screen: opens the store (`openDevice`), brings the
 * last reads back (`restoreQueryCache`) and the words left on the writing lines (`bringLineDraftsAhead`). It always
 * ends within `STORE_WAIT_MS`: the first screen never waits on it for longer. What is still waiting goes on in the
 * background and lands when the store answers.
 */
export const startDevice = (): Promise<DeviceStart> => {
  const opening = runBrowser(
    Effect.gen(function* () {
      const opened = yield* tryPromise(() => openDevice());
      yield* Effect.all(
        [tryPromise(() => restoreQueryCache()), tryPromise(() => bringLineDraftsAhead())],
        { concurrency: "unbounded" },
      );
      return opened;
    }).pipe(
      // failure-policy: a store that cannot be read leaves the screens to read from the server, as on a device that has nothing yet; the next open asks again
      Effect.catchTag("BrowserOperationError", () => Effect.succeed<DeviceStart>("ready")),
    ),
  );
  return runBrowser(
    tryPromise(() => opening).pipe(
      // failure-policy: `opening` handles its own rejections above; fall back to ready defensively
      Effect.catchTag("BrowserOperationError", () => Effect.succeed<DeviceStart>("ready")),
      Effect.timeoutOrElse({
        duration: STORE_WAIT,
        orElse: () => Effect.succeed<DeviceStart>("held"),
      }),
    ),
  );
};
