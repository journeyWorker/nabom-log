import { Effect } from "effect";
import { useRef, useState } from "react";
import { runBrowser, tryPromise } from "../runtime/index.ts";
import { useSingleFlight } from "../lib/use-single-flight.ts";

/**
 * Ending one row of a list after asking once (an access key, a login): which row is asked about, the rows whose end has
 * gone to the server and is not answered, and why the last one did not go (`sayOf` what `end` rejected with; each
 * failure a value of its own, in the same words too). The row asked about stays named while its question leaves the
 * screen. `stayed`: whether no row has been asked about since the end answered last was sent (`AnswerNotice` takes the
 * person to what answers it only then). Nothing is kept to be sent later.
 */
export const useEnding = <Row extends { readonly id: string }>(
  end: (row: Row) => Promise<void>,
  sayOf: (cause: unknown) => string,
) => {
  const [question, setQuestion] = useState<
    { readonly row: Row; readonly open: boolean } | undefined
  >(undefined);
  const [error, setError] = useState<{ readonly words: string } | undefined>(undefined);
  /* the questions put so far, and how many there had been when the end answered last was sent */
  const asks = useRef(0);
  const answered = useRef(0);
  const [waiting, setWaiting] = useState<ReadonlySet<string>>(new Set());
  const once = useSingleFlight();

  const leave = (): void => setQuestion((asked) => asked && { ...asked, open: false });
  return {
    asked: question?.row,
    open: question?.open === true,
    error,
    stayed: (): boolean => asks.current === answered.current,
    isWaiting: (row: Row): boolean => waiting.has(row.id),
    ask: (row: Row): void => {
      asks.current += 1;
      setQuestion({ row, open: true });
    },
    leave,
    confirm: (): void => {
      // a second press lands on the question as it leaves: it was answered
      if (question?.open !== true) return;
      const { row } = question;
      const sent = asks.current;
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
                Effect.sync(() => setError({ words: sayOf(cause) })),
              ),
              Effect.ensuring(
                Effect.sync(() => {
                  answered.current = sent;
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
