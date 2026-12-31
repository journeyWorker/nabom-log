/**
 * The reads a screen holds that failed for want of a connection are read again when the connection is back, and again
 * after 2s, 4s, 8s … and no later than every 30s for as long as the device is online and one still fails. Without it the
 * screen says "no connection" (`stale`) until a person presses something: the first request after a change of connection
 * is often the one that fails (a socket the browser kept from before), and TanStack Query asks only once when the
 * connection returns.
 */
import type { QueryClient, QueryFilters } from "@tanstack/react-query";
import { Duration, Effect } from "effect";
import { NetworkError } from "~/shared/api/index.ts";
import { sayRereading } from "~/shared/lib/window/index.ts";
import { afterDelay, runBrowser, tryPromise } from "../runtime/index.ts";

export const FIRST_REREAD_MS = Duration.toMillis(Duration.seconds(2));
export const LONGEST_REREAD_MS = Duration.toMillis(Duration.seconds(30));

/** The reads a screen has open whose last try ended for want of a connection (not one the server answered with a refusal). */
const failedForWantOfConnection: QueryFilters = {
  type: "active",
  predicate: (query) => query.state.status === "error" && query.state.error instanceof NetworkError,
};

export interface Rereading {
  /** The connection is back or the app shows again: read what failed now, then on the schedule while it still fails. */
  readonly now: () => void;
  /** Nothing is read again from here on. */
  readonly stop: () => void;
}

/** `canReach` says whether the device is online: the schedule goes on only while it is. */
export const rereadFailed = (client: QueryClient, canReach: () => boolean): Rereading => {
  let cancelTimer: (() => void) | undefined;
  let generation = 0;
  let wait = FIRST_REREAD_MS;
  let stopped = false;

  const reread = (): void => {
    cancelTimer?.();
    cancelTimer = undefined;
    const token = ++generation;
    void runBrowser(
      Effect.gen(function* () {
        if (stopped || !canReach()) {
          sayRereading(false);
          return;
        }
        sayRereading(true);
        // a read already on its way is not started over: it is the one that is waited for
        yield* tryPromise(() =>
          client.refetchQueries(failedForWantOfConnection, { cancelRefetch: false }),
        );
        if (token !== generation) return;
        if (
          stopped ||
          !canReach() ||
          client.getQueryCache().findAll(failedForWantOfConnection).length === 0
        ) {
          wait = FIRST_REREAD_MS;
          sayRereading(false);
          return;
        }
        const delay = wait;
        wait = Math.min(wait * 2, LONGEST_REREAD_MS);
        cancelTimer = afterDelay(Duration.millis(delay), () => {
          if (token === generation && !stopped) reread();
        });
      }).pipe(Effect.catchTag("BrowserOperationError", (err) => Effect.die(err.cause))),
    );
  };

  return {
    now: () => {
      wait = FIRST_REREAD_MS;
      reread();
    },
    stop: () => {
      stopped = true;
      generation += 1;
      cancelTimer?.();
      cancelTimer = undefined;
      sayRereading(false);
    },
  };
};
