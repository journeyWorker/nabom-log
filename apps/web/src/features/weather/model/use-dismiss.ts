import { useQueryClient } from "@tanstack/react-query";
import { Effect } from "effect";
import { useState } from "react";
import { rainNoticesDismiss, rainNoticesList, send } from "~/shared/api/index.ts";
import { uuidv7 } from "~/shared/lib/ids.ts";
import { runBrowser, tryPromise } from "~/shared/runtime/index.ts";

/**
 * `그대로 둘게요`: leaves plans where they are. One notice, or all that a line speaks for (the nearest and `외 1개`):
 * they go one after the other, and the line goes when the server has them, so the other devices agree. A notice that
 * did not go stays, with the words that say so, and pressing again sends the rest.
 */
export const useDismissNotice = () => {
  const client = useQueryClient();
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  return {
    pending,
    failed,
    dismiss: (ids: ReadonlyArray<string>): Promise<void> =>
      runBrowser(
        Effect.gen(function* () {
          if (pending) return;
          setPending(true);
          setFailed(false);
          yield* Effect.gen(function* () {
            for (const id of ids)
              yield* tryPromise(() => send(rainNoticesDismiss, { id }, uuidv7()));
          }).pipe(
            // failure-policy: the notices that went are gone from the line, the rest stay and say it did not go
            Effect.catchTag("BrowserOperationError", () => Effect.sync(() => setFailed(true))),
            Effect.ensuring(
              tryPromise(() => client.invalidateQueries({ queryKey: [rainNoticesList.name] })).pipe(
                Effect.catchTag("BrowserOperationError", ({ cause }) => Effect.die(cause)),
                Effect.ensuring(Effect.sync(() => setPending(false))),
              ),
            ),
          );
        }),
      ),
  };
};
