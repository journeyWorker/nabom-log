import type { QueryClient } from "@tanstack/react-query";
import { readAsked, readLanded } from "~/shared/outbox/index.ts";

/**
 * Puts the reads of `client` in the one order of this page's reads and writes (`shared/outbox/settling.ts`), which says
 * which writes the server applied a read has: each try of a read takes its place as it is asked (the wrapper TanStack
 * Query runs around every try of a query function, its `persister`), and a read that lands holds the place of the try it
 * answers and the journal's head its answer said (the try's signal is the one its query function asks with). What a
 * screen writes into the cache itself (`setQueryData`) was not asked of the server and keeps the place the read had. Put
 * on the app's client once, before anything is read.
 */
export const orderReads = (client: QueryClient): void => {
  const defaults = client.getDefaultOptions();
  client.setDefaultOptions({
    ...defaults,
    queries: {
      ...defaults.queries,
      persister: (queryFn, context, query) => {
        readAsked(query, context.signal, query.state.fetchMeta?.fetchMore !== undefined);
        return queryFn(context);
      },
    },
  });
  client.getQueryCache().subscribe((event) => {
    if (event.type === "updated" && event.action.type === "success" && event.action.manual !== true)
      readLanded(event.query);
  });
};
