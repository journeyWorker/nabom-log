import { Effect } from "effect";
import { runBrowser, tryPromise } from "../runtime/index.ts";

/** The name of the lock a window takes to send a person's writes: one window of the device at a time. */
const lockOf = (owner: string): string => `nabom-send:${owner}`;

/**
 * Runs `send` as the one window of this device that sends `owner`'s writes. The writes are the person's, not a window's:
 * several windows of the app (the installed app beside two browser tabs) would otherwise each send them, and each
 * refuse them. A window that finds another sending does not (`elsewhere`) and asks again later. The window that sends
 * can be one that never finishes (a tab the browser froze): `steal` takes the lock from it, which is safe because every
 * try of a write carries the same key and the server applies it once. A window that had the lock taken from it ends as
 * `elsewhere` too: the other sends now. A browser without the Web Locks API has every window send, as before.
 */
export const alone = <Stop>(
  owner: string,
  steal: boolean,
  send: () => Promise<Stop>,
): Promise<Stop | "elsewhere"> =>
  runBrowser(
    Effect.gen(function* () {
      if (typeof navigator === "undefined" || !("locks" in navigator))
        return yield* tryPromise(send);
      return yield* tryPromise(() =>
        navigator.locks.request(
          lockOf(owner),
          steal ? { steal: true } : { ifAvailable: true },
          (lock): "elsewhere" | Promise<Stop> => (lock === null ? "elsewhere" : send()),
        ),
      ).pipe(
        Effect.catchTag("BrowserOperationError", (err) =>
          err.cause instanceof DOMException && err.cause.name === "AbortError"
            ? Effect.succeed("elsewhere" as const)
            : Effect.die(err.cause),
        ),
      );
    }).pipe(Effect.catchTag("BrowserOperationError", (err) => Effect.die(err.cause))),
  );
