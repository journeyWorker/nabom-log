import { Effect } from "effect";
import { useState } from "react";
import { runBrowser, tryPromise } from "../runtime/index.ts";
import { useSingleFlight } from "../lib/use-single-flight.ts";

/**
 * Ending one row of a list after asking once (an access key, a login): which row is asked about, the rows whose end has
 * gone to the server and is not answered, and why the last one did not go (`sayOf` what `end` rejected with). The row
 * asked about stays named while its question leaves the screen. Nothing is kept to be sent later.
 */
export const useEnding = <Row extends { readonly id: string }>(
  end: (row: Row) => Promise<void>,
  sayOf: (cause: unknown) => string,
) => {
  const [question, setQuestion] = useState<
    { readonly row: Row; readonly open: boolean } | undefined
  >(undefined);
  const [error, setError] = useState<string | undefined>(undefined);
  const [waiting, setWaiting] = useState<ReadonlySet<string>>(new Set());
  const once = useSingleFlight();

  const leave = (): void => setQuestion((asked) => asked && { ...asked, open: false });
  return {
    asked: question?.row,
    open: question?.open === true,
    error,
    isWaiting: (row: Row): boolean => waiting.has(row.id),
    ask: (row: Row): void => setQuestion({ row, open: true }),
    leave,
    confirm: (): void => {
      // a second press lands on the question as it leaves: it was answered
      if (question?.open !== true) return;
      const { row } = question;
      leave();
      setError(undefined);
      // held in the handler too: a second press can come before the first is drawn as waiting
      void once(row.id, () =>
        runBrowser(
          Effect.gen(function* () {
            setWaiting((was) => new Set(was).add(row.id));
            yield* tryPromise(() => end(row)).pipe(
              // failure-policy: an end that did not go is told on the screen in words (`error`), nothing is lost
              Effect.catchTag("BrowserOperationError", ({ cause }) =>
                Effect.sync(() => setError(sayOf(cause))),
              ),
              Effect.ensuring(
                Effect.sync(() => {
                  setWaiting((was) => {
                    const next = new Set(was);
                    next.delete(row.id);
                    return next;
                  });
                }),
              ),
            );
          }),
        ),
      );
    },
  };
};
