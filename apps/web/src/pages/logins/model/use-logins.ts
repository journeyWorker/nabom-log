import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Duration, Effect, Option, Schema } from "effect";
import { useState } from "react";
import {
  ApiError,
  call,
  loginsDelete,
  loginsList,
  queryKeyOf,
  reasonOf,
  send,
  type Login,
  type Page,
} from "~/shared/api/index.ts";
import { m, type Say } from "~/shared/i18n/index.ts";
import { uuidv7 } from "~/shared/lib/ids.ts";
import { runBrowser, tryPromise } from "~/shared/runtime/index.ts";
import { DURATIONS } from "~/shared/ui/motion/index.ts";

const GONE = "LOGIN_NOT_FOUND";
const LOGOUT_REASONS: Readonly<Record<string, Say>> = {
  network: m.logins_error_offline,
  [GONE]: m.logins_error_gone,
};

/** Why a logout did not go, with what to do next. */
export const logoutReason = (cause: unknown): string =>
  reasonOf(cause, LOGOUT_REASONS, m.logins_error)();

/* read leniently: the login has ended whatever else the answer says */
const decodeEnded = Schema.decodeUnknownOption(Schema.Struct({ unboundDropped: Schema.Boolean }));

const KEY = queryKeyOf(loginsList);

/** This device's login first, the others in `places` (their ids as first shown), and one not shown yet after them, in the server's order. */
const inPlaces = (
  logins: ReadonlyArray<Login>,
  places: ReadonlyArray<string>,
): ReadonlyArray<Login> => {
  const placeOf = ({ id, current }: Login): number => {
    if (current) return -1;
    const at = places.indexOf(id);
    return at < 0 ? places.length : at;
  };
  return logins.toSorted((a, b) => placeOf(a) - placeOf(b));
};

/**
 * The person's logins, and logging another one out. That is not a write of the outbox: it goes straight to the server or
 * not at all, for a phone that was lost must not look logged out while it is not. A login that ended leaves the list at
 * once and the list is read again either way. While the screen is open a row keeps its place: what was read before is
 * shown first, and a read that lands later moves none of it (D40). `unboundDropped`: the notifications of a device that
 * had not said which login it is went with one of them, and stays so until the screen is left.
 */
export const useLogins = () => {
  const client = useQueryClient();
  const query = useQuery({
    queryKey: KEY,
    queryFn: ({ signal }) => call(loginsList, {}, signal),
  });
  const [unboundDropped, setUnboundDropped] = useState(false);
  const [places, setPlaces] = useState<ReadonlyArray<string>>([]);
  const logins = query.data && inPlaces(query.data.items, places);
  const unseen = logins?.filter((login) => !places.includes(login.id)) ?? [];
  if (unseen.length > 0) setPlaces([...places, ...unseen.map((login) => login.id)]);

  const takeOut = (id: string) =>
    Effect.sync(() => {
      client.setQueryData<Page<Login>>(
        KEY,
        (held) => held && { ...held, items: held.items.filter((login) => login.id !== id) },
      );
    });

  return {
    logins,
    isError: query.isError,
    retry: () => void query.refetch(),
    unboundDropped,
    /** Rejects with what the request failed with (`logoutReason` says it). */
    logout: ({ id }: Login): Promise<void> =>
      runBrowser(
        Effect.gen(function* () {
          const answer = yield* tryPromise(() => send(loginsDelete, { id }, uuidv7())).pipe(
            Effect.tapError(({ cause }) =>
              cause instanceof ApiError && cause.code === GONE ? takeOut(id) : Effect.void,
            ),
            Effect.tap(() => takeOut(id)),
            Effect.ensuring(
              Effect.sync(() => {
                void client.invalidateQueries({ queryKey: KEY });
              }),
            ),
          );
          const ended = decodeEnded(answer);
          if (Option.isNone(ended) || !ended.value.unboundDropped) return;
          // the row folds first, then the line over the list opens
          yield* Effect.sleep(Duration.seconds(DURATIONS.fast));
          setUnboundDropped(true);
        }).pipe(Effect.catchTag("BrowserOperationError", ({ cause }) => Effect.die(cause))),
      ),
  };
};
