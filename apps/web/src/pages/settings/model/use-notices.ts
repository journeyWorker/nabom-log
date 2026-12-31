import { useQuery } from "@tanstack/react-query";
import { Effect, Schema } from "effect";
import { download } from "~/shared/api/index.ts";
import { NOTICES_FILE, type Notice } from "~/shared/pwa/index.ts";
import { runBrowser, tryPromise } from "~/shared/runtime/index.ts";
import { groupNotices } from "./notices.ts";

const readNotices = Schema.decodeUnknownEffect(
  Schema.fromJsonString(
    Schema.Array(
      Schema.Struct({
        name: Schema.String,
        version: Schema.optionalKey(Schema.String),
        license: Schema.String,
        source: Schema.String,
        text: Schema.String,
        wholeRepository: Schema.optionalKey(Schema.Literal(true)),
      }),
    ),
  ),
);

/**
 * The notices of the build the server has now. Opening the list asks for them, however recent the last answer is: the
 * file keeps its name from one build to the next, so the browser asks whether its copy still is the server's. When
 * the server does not answer with it the service worker gives the last one it had (`runtimeCaching`, `vite.config.ts`).
 */
export const useNotices = () => {
  const query = useQuery({
    queryKey: [NOTICES_FILE],
    queryFn: ({ signal }): Promise<ReadonlyArray<Notice>> =>
      runBrowser(
        Effect.gen(function* () {
          const response = yield* tryPromise(() => download(`/${NOTICES_FILE}`, signal));
          const text = yield* tryPromise(() => response.text());
          return yield* readNotices(text);
        }).pipe(Effect.catchTag("BrowserOperationError", ({ cause }) => Effect.die(cause))),
        { signal },
      ),
    select: groupNotices,
    staleTime: 0,
  });
  return {
    groups: query.data,
    isError: query.isError,
    retry: () => void query.refetch(),
  };
};
