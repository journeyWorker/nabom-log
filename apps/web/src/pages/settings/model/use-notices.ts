import { useQuery } from "@tanstack/react-query";
import { Schema } from "effect";
import { download } from "~/shared/api/index.ts";
import { NOTICES_FILE, type Notice } from "~/shared/pwa/index.ts";
import { groupNotices } from "./notices.ts";

const readNotices: (text: string) => ReadonlyArray<Notice> = Schema.decodeUnknownSync(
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
    queryFn: async ({ signal }) =>
      readNotices(await (await download(`/${NOTICES_FILE}`, signal)).text()),
    select: groupNotices,
    staleTime: 0,
  });
  return {
    groups: query.data,
    isError: query.isError,
    retry: () => void query.refetch(),
  };
};
