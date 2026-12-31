import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Effect, Option, Schema } from "effect";
import { useEffect, useMemo, useRef } from "react";
import { useViewer } from "~/shared/auth/index.ts";
import { useSync } from "~/shared/sync/index.ts";
import { call, queryKeyOf } from "~/shared/api/index.ts";
import { invitesList, type Invite } from "~/shared/api/index.ts";
import { newId } from "~/shared/lib/ids.ts";
import { usePendingRows } from "~/shared/outbox/index.ts";
import { runBrowser, tryPromise } from "~/shared/runtime/index.ts";

/** What a waiting invite write holds, as the device kept it: a make has the address, a cancel the id alone. */
const decodeWaiting = Schema.decodeUnknownOption(
  Schema.Struct({ id: Schema.String, email: Schema.optional(Schema.String) }),
);

/**
 * The invites the server has, with the person's own adds and cancels that have not gone yet applied on top, so a
 * change shows at once. When the device's waiting invite writes go, the list is read again.
 */
export const useInvites = () => {
  const owner = useViewer().data?.id;
  const waiting = usePendingRows(owner).filter((row) => row.operation.startsWith("invites."));
  const client = useQueryClient();
  const { write } = useSync();
  const query = useQuery({
    queryKey: queryKeyOf(invitesList),
    queryFn: ({ signal }) => call(invitesList, {}, signal),
  });

  const reread = (): void => void client.invalidateQueries({ queryKey: [invitesList.name] });
  const before = useRef(waiting.length);
  useEffect(() => {
    if (waiting.length < before.current)
      void client.invalidateQueries({ queryKey: [invitesList.name] });
    before.current = waiting.length;
  }, [waiting.length, client]);

  const invites = useMemo((): ReadonlyArray<Invite> | undefined => {
    if (query.data === undefined) return undefined;
    return waiting.reduce<ReadonlyArray<Invite>>((list, row) => {
      const decoded = decodeWaiting(row.input);
      if (Option.isNone(decoded)) return list;
      const input = decoded.value;
      if (row.operation === "invites.create")
        return list.some((invite) => invite.id === input.id)
          ? list
          : [...list, { id: input.id, email: input.email ?? "" }];
      return row.operation === "invites.delete"
        ? list.filter((invite) => invite.id !== input.id)
        : list;
    }, query.data.items);
  }, [query.data, waiting]);

  return {
    invites,
    isError: query.isError,
    retry: () => void query.refetch(),
    add: (email: string): Promise<boolean> =>
      runBrowser(
        Effect.gen(function* () {
          const sent = yield* tryPromise(() =>
            write("invites.create", { id: newId("inv"), email }),
          );
          if (sent) reread();
          return sent;
        }).pipe(Effect.catchTag("BrowserOperationError", ({ cause }) => Effect.die(cause))),
      ),
    revoke: (id: string): Promise<boolean> =>
      runBrowser(
        Effect.gen(function* () {
          const sent = yield* tryPromise(() => write("invites.delete", { id }));
          if (sent) reread();
          return sent;
        }).pipe(Effect.catchTag("BrowserOperationError", ({ cause }) => Effect.die(cause))),
      ),
  };
};
