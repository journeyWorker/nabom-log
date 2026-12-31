import type { Transaction } from "dexie";
import { Duration, Effect } from "effect";
import { afterDelay, BrowserOperationError, runBrowser } from "../runtime/index.ts";
import { reportHandled } from "../telemetry/index.ts";
import { StoreSilent } from "./db.ts";

/** A store that did not answer in time must not keep a write it was too late to acknowledge. */
export const keepWithin = <Kept>(
  owner: string,
  within: number | undefined,
  write: (withinTransaction: (own: Transaction) => Promise<Kept>) => Promise<Kept>,
  keep: () => Promise<Kept>,
): Promise<Kept> =>
  runBrowser(
    Effect.callback<Kept, StoreSilent | BrowserOperationError>((resume) => {
      let transaction: Transaction | undefined;
      let givenUp = false;
      let settled = false;
      let cancelTimer: (() => void) | undefined;

      const finish = (effect: Effect.Effect<Kept, StoreSilent | BrowserOperationError>): void => {
        if (settled) return;
        settled = true;
        cancelTimer?.();
        resume(effect);
      };

      const keeping = write((own) => {
        transaction = own;
        if (givenUp) {
          own.abort();
          throw new StoreSilent(owner);
        }
        return keep();
      });

      if (within !== undefined) {
        cancelTimer = afterDelay(Duration.millis(within), () => {
          if (settled) return;
          givenUp = true;
          try {
            transaction?.abort();
          } catch (error) {
            // the store is already committing the row: it is kept, and `keeping` says so
            givenUp = false;
            reportHandled("device-store", error, ["InvalidStateError"]);
            return;
          }
          finish(Effect.fail(new StoreSilent(owner)));
        });
      }

      void keeping.then(
        (value) => finish(Effect.succeed(value)),
        (error: unknown) =>
          finish(
            Effect.fail(
              givenUp ? new StoreSilent(owner) : new BrowserOperationError({ cause: error }),
            ),
          ),
      );

      return Effect.sync(() => {
        cancelTimer?.();
      });
    }).pipe(Effect.catchTag("BrowserOperationError", (err) => Effect.die(err.cause))),
  );
