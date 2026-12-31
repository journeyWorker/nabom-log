import { Duration, Effect } from "effect";
import { lastViewer } from "~/shared/auth/index.ts";
import { moveLegacyStore, openDeviceStore } from "~/shared/outbox/index.ts";
import { runBrowser, tryPromise } from "~/shared/runtime/index.ts";

const LEGACY_WAIT = Duration.millis(1500);

/**
 * How long the app waits for the old database's move before it opens the store without it. The old database answers
 * when nothing holds it, in a moment; when a tab of an older build holds it, or a window of this build left a question
 * to it unanswered, it does not answer at all (`shared/outbox/legacy-store.ts`), and what the person writes must not
 * wait on that.
 */
export const LEGACY_WAIT_MS = Duration.toMillis(LEGACY_WAIT);

/**
 * What the app does with the device's store as it opens, before anything reads it (`start-device.ts`, ahead of
 * `restoreQueryCache`):
 *
 * - the old single database, if the device still has it, is moved into the databases of the people it belongs to, once
 *   (`shared/outbox/legacy-store.ts`, which says when this step can go), for at most `LEGACY_WAIT_MS`. A tab of the
 *   build before this one that still holds it open leaves it unmoved (`held`, which the screen says); one that does not
 *   answer in time is let go the same way, and moves nothing from then on. The first open after that tab is closed
 *   moves it;
 * - the store that is opened is the one of the person the device last had signed in, whatever became of the move. With
 *   no mark of one there is no store to open: whoever signs in next gets theirs (`noteViewer`).
 */
export const openDevice = (): Promise<"ready" | "held"> =>
  runBrowser(
    Effect.gen(function* () {
      const giveUp = new AbortController();
      const moved = yield* tryPromise(() => moveLegacyStore(giveUp.signal)).pipe(
        // failure-policy: the move puts the same rows by their own keys, so the next open does it again; the app opens meanwhile on what the people have in their own stores
        Effect.catchTag("BrowserOperationError", () => Effect.succeed<"done" | "held">("done")),
        Effect.timeoutOrElse({
          duration: LEGACY_WAIT,
          orElse: () =>
            Effect.sync(() => {
              giveUp.abort();
              return "held" as const;
            }),
        }),
      );
      const last = lastViewer();
      if (last !== undefined) openDeviceStore(last.id);
      return moved === "held" ? "held" : "ready";
    }),
  );
