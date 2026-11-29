import { QueryClient, onlineManager, type DehydrateOptions } from "@tanstack/react-query";
import {
  persistQueryClientRestore,
  persistQueryClientSave,
  persistQueryClientSubscribe,
} from "@tanstack/react-query-persist-client";
import { NetworkError } from "~/shared/api/index.ts";
import { rememberReadNames } from "~/shared/outbox/index.ts";
import {
  CACHE_VERSION,
  closingPersister,
  KEEP_FOR,
  prepareCache,
  queryPersister,
} from "~/shared/auth/index.ts";

/**
 * How long a read with nobody looking at it stays in memory: the longest a timer can wait (2^31 - 1 ms, about 24.8
 * days). A longer one is run at once by the browser, so a read brought back from the device (nobody looks at it until
 * its screen mounts) would be dropped before the screen could use it. What is kept on the device is a rule of its own
 * (`KEEP_FOR`, below and `prepareCache`), not this.
 */
const IN_MEMORY_FOR = 2 ** 31 - 1;

/* the browser knows when it has no connection; the query client only hears the change of it, so it starts from what is */
onlineManager.setOnline(navigator.onLine);

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      gcTime: IN_MEMORY_FOR,
      /* a read is tried whatever the browser says about the connection: with no connection it ends at once as a read that
         could not be made (the screen says so and offers a retry) instead of waiting on a connection that may not come */
      networkMode: "always",
      retry: (count, error) => !(error instanceof NetworkError) && count < 1,
      refetchOnWindowFocus: true,
    },
  },
});

/* the names of the plans and routines that are read are kept: a refused record is told with the name of what it was about, which may be gone from the reads by then */
queryClient.getQueryCache().subscribe((event) => {
  if (event.type === "updated" && event.action.type === "success")
    rememberReadNames(event.query.queryKey[0], event.query.state.data);
});

/**
 * Brings the last reads back from the device before the first screen asks for them, then keeps saving. What the copy
 * may be used for is decided first (`prepareCache`: the version of the contract, whose it is, how long since it was
 * opened); the age is that decision's, so the restore itself has none. What is saved is every read that was made
 * (the month, each day opened, the someday list, the growth numbers, the routines, the emotions, the profile) and
 * read within the last 30 days; the photos are not in it (a photo's file is the browser's cache, not this). Several
 * windows of the device save into the one copy and each read keeps the latest made (`mergeReads`).
 */
export const restoreQueryCache = async (): Promise<void> => {
  if ((await prepareCache()) === "restore") {
    await persistQueryClientRestore({
      queryClient,
      persister: queryPersister,
      maxAge: Infinity,
      buster: CACHE_VERSION,
    });
    for (const query of queryClient.getQueryCache().findAll())
      rememberReadNames(query.queryKey[0], query.state.data);
  }
  const dehydrateOptions: DehydrateOptions = {
    /* a read whose latest try failed (no connection) still holds what was read before: that is what a closed app shows */
    shouldDehydrateQuery: (query) =>
      query.state.data !== undefined && Date.now() - query.state.dataUpdatedAt <= KEEP_FOR,
  };
  const save = { queryClient, buster: CACHE_VERSION, dehydrateOptions };
  persistQueryClientSubscribe({ ...save, persister: queryPersister });
  // the app goes to the back or away: the saves wait a second after each other, and a closed app shows the last copy that was saved, so what is held is saved now
  const saveNow = (): void => {
    // failure-policy: a copy that could not be saved leaves the one before it; the next save of this app tries again
    persistQueryClientSave({ ...save, persister: closingPersister }).catch(() => undefined);
  };
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") saveNow();
  });
  window.addEventListener("pagehide", saveNow);
};
