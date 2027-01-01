import type { Whoami } from "@nabom/contract";
import { queryOptions, useQuery, type QueryClient } from "@tanstack/react-query";
import { Duration, Effect } from "effect";
import { ApiError, endsSession, NetworkError } from "../api/errors.ts";
import { runBrowser, tryPromise } from "../runtime/index.ts";
import { lastViewer, viewerReplaced } from "./device.ts";
import { noteViewer } from "./forget.ts";
import { fetchWhoami } from "./session.ts";

/**
 * Who is signed in. The server's session answers. When it cannot be reached the person the device last had signed in
 * is who it opens for (decisions D27: a closed app with no connection is that person's screen; so is a server that says it
 * cannot answer now, a 5xx the store being busy is answered with); the server's answer
 * decides as soon as there is one. When the server says nobody is signed in (or the invite is gone) the one that
 * heard it, whichever request it was, has the device let go of the person (`app/session.ts`).
 *
 * `networkMode: "always"`: the question is asked whatever the browser says about the connection, so a device that
 * thinks it is offline (and has no copy of the answer) opens the screen of the last person instead of waiting.
 */
/** Whether `error` is the server not being able to say who is signed in (nothing came back, or it said to try again), as opposed to it saying nobody is. */
const unansweredNow = (error: unknown): boolean =>
  error instanceof NetworkError ||
  (error instanceof ApiError && !endsSession(error.code) && error.retryable);

const VIEWER_STALE = Duration.minutes(5);

export const viewerQuery = queryOptions({
  queryKey: ["whoami"],
  queryFn: ({ signal, client }) =>
    runBrowser(
      Effect.gen(function* () {
        const viewer = yield* tryPromise(() => fetchWhoami(signal));
        yield* tryPromise(() => noteViewer(client, viewer));
        return viewer;
      }).pipe(
        Effect.catchTag("BrowserOperationError", ({ cause }) => {
          // no answer, or an answer that says it cannot answer now (the store busy: a 5xx in the server's envelope): the person the device last had is who it opens for, unless this window already draws someone else (it is being opened anew). Only the end of the login (401, 403) decides otherwise
          const last = unansweredNow(cause) && !viewerReplaced() ? lastViewer() : undefined;
          if (last !== undefined) return Effect.succeed(last);
          return Effect.die(cause);
        }),
      ),
    ),
  staleTime: Duration.toMillis(VIEWER_STALE),
  retry: false,
  networkMode: "always",
});

export const useViewer = () => useQuery(viewerQuery);

/**
 * Who this device already knows is signed in, without asking the server: the answer the cache holds, else the person
 * the device last had signed in (`lastViewer`, the mark the end of a session takes off, `forget.ts`). None for a device nobody has used,
 * or one that let the person go.
 */
export const knownViewer = (client: QueryClient): Whoami | undefined =>
  client.getQueryData(viewerQuery.queryKey) ?? lastViewer();
