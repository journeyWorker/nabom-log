import { QueryClient, onlineManager, type Query } from "@tanstack/react-query";
import { Duration, Effect } from "effect";
import {
  daysGet,
  daysList,
  emotionsList,
  holidaysList,
  insightsList,
  NetworkError,
  photosList,
  planItemsList,
  planSeriesExpand,
  listOrdersList,
  profileGet,
  restPeriodsList,
  routinesList,
  stickersList,
  whoami,
} from "~/shared/api/index.ts";
import { rememberReadNames } from "~/shared/outbox/index.ts";
import { bringReadsBack, keepReadsOnDevice, KEEP_FOR, prepareCache } from "~/shared/auth/index.ts";
import { nowMillis, runBrowser, tryPromise } from "~/shared/runtime/index.ts";
import { askBehindJournal, orderReads, touches } from "~/shared/sync/index.ts";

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

/* which writes each read has is told by the order the reads were asked in, not by when they landed (`orderReads`) */
orderReads(queryClient);

/* the names of the plans and routines that are read are kept: a refused record is told with the name of what it was about, which may be gone from the reads by then */
queryClient.getQueryCache().subscribe((event) => {
  if (event.type === "updated" && event.action.type === "success")
    rememberReadNames(event.query.queryKey[0], event.query.state.data);
});

/**
 * The reads a closed app shows: the plans and their repeats (the month, each day opened, the someday list, the to-dos
 * of a plan) and the orders of the lists, the days, emotions and photos of a month, the routines, stickers and rests, the holidays, the growth
 * numbers, the profile and who is signed in. What else the app reads (the invites, the reports, the access keys, the
 * logins, the weather, the exports) is asked again when its screen opens, and is not kept.
 */
const KEPT_READS: ReadonlySet<string> = new Set([
  planItemsList.name,
  planSeriesExpand.name,
  listOrdersList.name,
  daysList.name,
  daysGet.name,
  emotionsList.name,
  photosList.name,
  routinesList.name,
  stickersList.name,
  restPeriodsList.name,
  holidaysList.name,
  insightsList.name,
  profileGet.name,
  whoami.name,
]);

/** Whether a read is kept on the device: one of the kinds above, read within the last 30 days (a read whose latest try failed still holds what was read before: that is what a closed app shows). */
const isKept = (query: Query): boolean =>
  KEPT_READS.has(String(query.queryKey[0])) &&
  nowMillis() - query.state.dataUpdatedAt <= Duration.toMillis(KEEP_FOR);

/* what keeps the reads now: a restore made again (a test opening the app again in one process) stops it first */
let keeping: { readonly stop: () => void } | undefined;

/**
 * Brings the last reads back from the device before the first screen asks for them, then keeps saving: each read that
 * lands is put in its row, the reads that did not change are not written again (`persist.ts`). What the copy may be used
 * for is decided first (`prepareCache`: the version of the contract, whose it is, how long since it was opened).
 * Several windows of the device save into the same rows and each row keeps the read made last, by the server's order.
 * A read brought back is as fresh as its age says; who is signed in is asked at every open all the same, and its answer
 * says how far the journal is: the reads behind it are asked again, and only they (`askBehindJournal`).
 */
export const restoreQueryCache = (): Promise<void> =>
  runBrowser(
    Effect.gen(function* () {
      if ((yield* tryPromise(() => prepareCache())) === "restore") {
        yield* tryPromise(() => bringReadsBack(queryClient));
        for (const query of queryClient.getQueryCache().findAll())
          rememberReadNames(query.queryKey[0], query.state.data);
        void queryClient.invalidateQueries({ queryKey: [whoami.name], refetchType: "none" });
        askBehindJournal(queryClient);
      }
      keeping?.stop();
      const kept = keepReadsOnDevice(queryClient, isKept, touches);
      // the app goes to the back or away: the saves wait a second after each other, and a closed app shows the last copy that was saved, so what changed is saved now
      const saveNow = (): void => void kept.saveNow();
      const hidden = (): void => {
        if (document.visibilityState === "hidden") saveNow();
      };
      document.addEventListener("visibilitychange", hidden);
      window.addEventListener("pagehide", saveNow);
      keeping = {
        stop: () => {
          kept.stop();
          document.removeEventListener("visibilitychange", hidden);
          window.removeEventListener("pagehide", saveNow);
        },
      };
    }),
  );
