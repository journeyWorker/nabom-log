/**
 * Sends the writes waiting on the device: when the app opens, shows again, comes online, and right after a write.
 * Nothing is sent while the browser says there is no connection: the writes stay on the device, counted, until the
 * connection is back. An unreachable server, or a device store that does not answer this window (another window holds
 * it), is tried again after 1s, then twice as long each time, up to 30 seconds; the
 * connection coming back, or the app showing again, sends at once. One window of the device sends a person's writes
 * (`flush`'s lock); the others look again every few seconds and hear from the sender what the server applied. A
 * session the server ended stops it without losing anything (what the device lets go of is `app/session.ts`'s);
 * an out-of-date app stops it and asks for a new open.
 */
import { onlineManager, useQueryClient, type Query, type QueryClient } from "@tanstack/react-query";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { lastViewer, useViewer } from "~/shared/auth/index.ts";
import {
  daysList,
  emotionsList,
  photosList,
  planItemsList,
  planSeriesExpand,
  restPeriodsList,
  routinesList,
  stickersList,
  type WriteInput,
  type WriteName,
} from "~/shared/api/index.ts";
import {
  appliedRows,
  compact,
  enqueue,
  flush,
  holdApplied,
  onAppliedElsewhere,
  openStoreOf,
  releaseApplied,
  StoreClosed,
  StoreSilent,
  type AppliedRow,
  type FlushStop,
} from "~/shared/outbox/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { showToast } from "~/shared/ui/index.ts";
import { trackRejection, trackWrite } from "~/shared/telemetry/index.ts";
import { rereadFailed } from "./reread.ts";

interface Sync {
  /**
   * Puts the write on the device, then sends it. False when the device could not keep it, and then the person is told why
   * (unless they have gone: a sign-out, the server's 403). `key` is given for a write
   * already sent once with it (straight to the server), so that this try is the same write for the server.
   */
  readonly write: <Name extends WriteName>(
    operation: Name,
    input: WriteInput<Name>,
    key?: string,
  ) => Promise<boolean>;
  /** Sends what waits on the device now (a record was put back among the waiting ones by `다시 보내기`). */
  readonly sendNow: () => void;
  /**
   * Sends what waits on the device and waits for the server's answers, for as long as `limit` allows (ms); a sign-out
   * sends before it asks. It says nothing of what is left: the caller counts what the device still holds.
   */
  readonly sendAll: (limit: number) => Promise<void>;
  readonly unsupported: boolean;
}

const SyncContext = createContext<Sync | undefined>(undefined);

const FIRST_WAIT = 1000;
const LONGEST_WAIT = 30_000;
/** How soon a window looks again when another window of the device is sending the person's writes. */
const ELSEWHERE_RECHECK_MS = 2000;
/** How long another window may be sending without finishing before this one takes over: a window the browser froze keeps the lock for ever. */
const STEAL_AFTER_MS = 30_000;
/** The longest a write waits for the device's store to keep it: past it the write is not kept and the person is told (`enqueue`). */
const STORE_ANSWER_MS = 5000;

/**
 * The reads a write is drawn over (the ones `useShownWrites` is given the time of): the days, photos, emotions, plans,
 * series, routines, rests and stickers. A read of one of them that nobody has open now (the page a form left for) is
 * still old when that page opens again, so it counts like an open one; a read of anything else (the invites, the
 * access keys, the reports, the insights) draws no write over itself, so it holds none.
 */
const OVERLAID_READS: ReadonlySet<string> = new Set([
  daysList.name,
  photosList.name,
  emotionsList.name,
  planItemsList.name,
  planSeriesExpand.name,
  routinesList.name,
  restPeriodsList.name,
  stickersList.name,
]);

/** A read of the kinds a write is drawn over: the app re-reads one that a tab left behind once a write is applied, so the copy the device keeps is not older than the write. */
export const isOverlaidRead = (query: Query): boolean =>
  OVERLAID_READS.has(String(query.queryKey[0]));

/**
 * Whether every read a screen draws a write over (one open now, or one of the overlaid kinds a page left for) was made
 * after the server applied `row`: nothing needs to draw it over a read any more. A read that was cancelled, that failed,
 * or that nobody has opened since is older than the write, and the write is drawn over it until it is not.
 */
const reflected =
  (client: QueryClient) =>
  (row: AppliedRow): boolean =>
    client
      .getQueryCache()
      .findAll()
      .every(
        (query) =>
          query.state.data === undefined ||
          query.state.dataUpdatedAt >= row.appliedAt ||
          (!query.isActive() && !OVERLAID_READS.has(String(query.queryKey[0]))),
      );

/** Whether a read a screen draws on now is older than a write the server applied: it is read again when it can be. */
const behind = (client: QueryClient): boolean =>
  appliedRows().some((row) =>
    client
      .getQueryCache()
      .findAll({ type: "active" })
      .some((query) => query.state.data !== undefined && query.state.dataUpdatedAt < row.appliedAt),
  );

export function SyncProvider({
  children,
  onChange,
  onWrite,
}: {
  readonly children: ReactNode;
  /** The flush is over and the server changed something: read again, once. Resolves when the read has landed. */
  readonly onChange: () => Promise<void>;
  /** A write is about to be kept: what is being read now is out of date, drop it. */
  readonly onWrite: () => Promise<void>;
}) {
  const viewer = useViewer();
  const owner = viewer.data?.id;
  const client = useQueryClient();
  const [unsupported, setUnsupported] = useState(false);
  const wait = useRef(FIRST_WAIT);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  /* since when another window has been sending this person's writes with this one not having its turn */
  const busySince = useRef<number | undefined>(undefined);

  /* what the server applied is drawn for the person who made it: another person, or nobody, has none of it */
  useEffect(() => {
    releaseApplied((row) => row.owner !== owner);
    return () => releaseApplied(() => true);
  }, [owner]);

  /* what was put on the device one by one while a text was typed (by an app of before, or while there was no connection) is one record per field when the app opens, before anything is counted or sent */
  useEffect(() => {
    if (owner === undefined) return;
    // failure-policy: the rows stay as they are, and the next open puts them together; sending does not wait for it
    void compact(owner).catch(() => undefined);
  }, [owner]);

  const run = useCallback(async (): Promise<FlushStop | undefined> => {
    if (owner === undefined || !navigator.onLine) return undefined;
    clearTimeout(timer.current);
    let changed = false;
    /* the window that sends has not finished in `STEAL_AFTER_MS`: this one sends in its place */
    const stealing =
      busySince.current !== undefined && Date.now() - busySince.current > STEAL_AFTER_MS;
    const reason = await flush(
      owner,
      {
        applied: (row) => {
          changed = true;
          holdApplied(row);
        },
        rejected: (row, error) => {
          changed = true;
          trackRejection(row.operation, error);
        },
        stopped: () => undefined,
      },
      { steal: stealing },
    );
    if (reason === "elsewhere") {
      /* another window of the device sends these writes (and tells this one what the server applied): look again soon */
      busySince.current ??= Date.now();
      timer.current = setTimeout(() => void run(), ELSEWHERE_RECHECK_MS);
      return reason;
    }
    busySince.current = undefined;
    if (changed) await onChange();
    /* what the server applied stays drawn over every read made before it (a cancelled one, one nobody has opened since, one that cannot be made now): a read that lands later holds it, and the write goes then */
    releaseApplied(reflected(client));
    if (reason === "idle") wait.current = FIRST_WAIT;
    if (reason === "unreachable" || reason === "unreadable") {
      timer.current = setTimeout(() => void run(), wait.current);
      wait.current = Math.min(wait.current * 2, LONGEST_WAIT);
    }
    if (reason === "unsupported") setUnsupported(true);
    return reason;
  }, [owner, onChange, client]);

  useEffect(() => {
    void run();
    /* the reads that failed for want of a connection are read again when it is back, and on a schedule while they still fail */
    const rereading = rereadFailed(client, () => navigator.onLine);
    const again = () => {
      wait.current = FIRST_WAIT;
      rereading.now();
      void run().then(async () => {
        if (behind(client) && onlineManager.isOnline()) {
          await onChange();
          releaseApplied(reflected(client));
        }
      });
    };
    /* a screen that was not open when the writes went up reads again when it opens: the writes the reads it holds lack are let go once every read has them */
    const unsubscribe = client.getQueryCache().subscribe((event) => {
      /* a read landed; one was dropped from the cache (a sign-out, or collected); a screen left a read: each can be the last that lacked a write */
      if (
        (event.type === "updated" && event.action.type === "success") ||
        event.type === "removed" ||
        event.type === "observerRemoved"
      )
        releaseApplied(reflected(client));
    });
    const visible = () => {
      if (document.visibilityState === "visible") again();
    };
    /* the connection is back: who is signed in is asked again, so a login the server ended meanwhile is heard now */
    const back = () => void client.invalidateQueries({ queryKey: ["whoami"] });
    window.addEventListener("online", back);
    window.addEventListener("online", again);
    document.addEventListener("visibilitychange", visible);
    return () => {
      window.removeEventListener("online", back);
      window.removeEventListener("online", again);
      document.removeEventListener("visibilitychange", visible);
      clearTimeout(timer.current);
      rereading.stop();
      unsubscribe();
    };
  }, [run, client, onChange]);

  /* the writes another window of the device sent: this window never heard the server's answer to them, so it draws them as applied until its reads have them, and reads again */
  useEffect(() => {
    if (owner === undefined) return;
    let reading: Promise<void> | undefined;
    let again = false;
    const refresh = (): void => {
      if (reading !== undefined) {
        again = true;
        return;
      }
      reading = onChange()
        .then(() => releaseApplied(reflected(client)))
        .finally(() => {
          reading = undefined;
          if (again) {
            again = false;
            refresh();
          }
        });
    };
    return onAppliedElsewhere((row) => {
      if (row.owner !== owner) return;
      holdApplied(row);
      refresh();
    });
  }, [owner, onChange, client]);

  const write = useCallback(
    async <Name extends WriteName>(
      operation: Name,
      input: WriteInput<Name>,
      key?: string,
    ): Promise<boolean> => {
      if (owner === undefined) return false;
      try {
        // not awaited: a read paused by no connection never settles, and the press must show at once
        void onWrite();
        await enqueue(owner, operation, input, key, STORE_ANSWER_MS);
        trackWrite(operation, input);
      } catch (error) {
        // the person has gone (a sign-out in this or another window, or the server's 403, let their store go and took the mark of who was here; another account signed in): nobody is left to tell, but this window still draws them, so it asks the server who is signed in and hears the login is over. Whoever is still here, with a store that fails or one that is not open yet, is told why this was not kept
        if (openStoreOf(owner) !== undefined || lastViewer()?.id === owner)
          showToast({
            message: (error instanceof StoreSilent || error instanceof StoreClosed
              ? m.errors_store_silent
              : m.errors_device_full)(),
          });
        else void client.invalidateQueries({ queryKey: ["whoami"] });
        return false;
      }
      void run();
      return true;
    },
    [owner, run, onWrite, client],
  );

  const sendNow = useCallback(() => void run(), [run]);
  const sendAll = useCallback(
    async (limit: number): Promise<void> => {
      const { promise: late, resolve } = Promise.withResolvers<void>();
      const timer = setTimeout(resolve, limit);
      /* what the person asked to go is waited for even when another window of the device sends it: it is asked after again until it has gone or `limit` has passed */
      const sending = async (): Promise<void> => {
        while ((await run()) === "elsewhere") {
          const { promise: next, resolve: ready } = Promise.withResolvers<void>();
          setTimeout(ready, ELSEWHERE_RECHECK_MS);
          await next;
        }
      };
      try {
        await Promise.race([sending(), late]);
      } finally {
        clearTimeout(timer);
      }
    },
    [run],
  );
  const value = useMemo(
    () => ({ write, sendNow, sendAll, unsupported }),
    [write, sendNow, sendAll, unsupported],
  );
  return <SyncContext.Provider value={value}>{children}</SyncContext.Provider>;
}

export const useSync = (): Sync => {
  const value = useContext(SyncContext);
  if (value === undefined) throw new Error("useSync needs a SyncProvider");
  return value;
};
