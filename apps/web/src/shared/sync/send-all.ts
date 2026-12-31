import { Duration, Effect, Schedule } from "effect";
import type { FlushStop } from "../outbox/index.ts";
import { runBrowser, tryPromise } from "../runtime/index.ts";

/**
 * Sends what waits on the device and waits for the answers for as long as `limit` allows (ms), also when another window of
 * the device is the one that sends (`elsewhere`): it asks again every `recheck` ms until the line has gone or the time is
 * out. Once the time is out it asks no more: the loop that was waiting is let go with the call, not left to ask for ever.
 */
export const sendAllWithin = (
  run: () => Promise<FlushStop | undefined>,
  limit: number,
  recheck: number,
): Promise<void> =>
  runBrowser(
    tryPromise(run).pipe(
      Effect.repeat({
        schedule: Schedule.spaced(Duration.millis(recheck)),
        while: (stop) => stop === "elsewhere",
      }),
      Effect.timeoutOption(Duration.millis(limit)),
      Effect.asVoid,
      Effect.catchTag("BrowserOperationError", (err) => Effect.die(err.cause)),
    ),
  );
