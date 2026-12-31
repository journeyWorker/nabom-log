import { Effect } from "effect";
import { useCallback, useRef } from "react";
import { runBrowser, tryPromise } from "../runtime/index.ts";

/**
 * Runs the work of a press once at a time: while the work of a name is running, the same name is not begun again and
 * the press is let go. A button that is waited for is drawn as waiting (`pending`), but it is drawn after the press,
 * and a second press can come before that frame (a double tap, Enter and a click, two events handled in one pass of
 * the screen), so the handler holds the line itself. Gives back what the work gave back, or `undefined` for a press
 * that was let go.
 */
export const useSingleFlight = (): (<Result>(
  name: string,
  work: () => Promise<Result>,
) => Promise<Result | undefined>) => {
  const running = useRef(new Set<string>());
  return useCallback(
    <Result>(name: string, work: () => Promise<Result>): Promise<Result | undefined> =>
      runBrowser(
        Effect.gen(function* () {
          if (running.current.has(name)) return undefined;
          running.current.add(name);
          return yield* Effect.ensuring(
            tryPromise(work).pipe(
              Effect.catchTag("BrowserOperationError", ({ cause }) => Effect.die(cause)),
            ),
            Effect.sync(() => {
              running.current.delete(name);
            }),
          );
        }),
      ),
    [],
  );
};
