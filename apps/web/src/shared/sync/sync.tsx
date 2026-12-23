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
import { onlineManager, useQueryClient, type QueryClient } from "@tanstack/react-query";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { lastViewer, useViewer } from "~/shared/auth/index.ts";
import { ApiError } from "~/shared/api/errors.ts";
import {
  photosList,
  type Page,
  type Photo,
  type WriteInput,
  type WriteName,
} from "~/shared/api/index.ts";
import { todayOf, type LocalDate } from "~/shared/lib/dates.ts";
import {
  appliedRows,
  compact,
  enqueue,
  erasePhotoSlot,
  flush,
  holdApplied,
  onAppliedElsewhere,
  openStoreOf,
  pickPhotoIntake,
  releaseApplied,
  resumePhotoIntake,
  StoreClosed,
  StoreSilent,
  waitingRowsOf,
  watchOthersPlaces,
  watchPhotoSlots,
  type FlushStop,
  type PhotoFill,
  type PhotoIntakeResult,
  type PhotoReplace,
  type PhotoRetry,
} from "~/shared/outbox/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { holdWhile, onUpdateHeld } from "~/shared/pwa/index.ts";
import { showToast } from "~/shared/ui/index.ts";
import { tellPersonMove } from "~/shared/ui/motion/index.ts";
import { reportDeviceWriteFailure, trackRejection, trackWrite } from "~/shared/telemetry/index.ts";
import { createRetrySchedule } from "./retry-schedule.ts";
import { rereadFailed } from "./reread.ts";
import { sendAllWithin } from "./send-all.ts";
import { behind, reflected } from "./touched.ts";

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
  /**
   * Starts the provider reads in this event. Storage and reduction belong to the signed-in account. The first files take
   * the places of `fill`, the others go after the day's photos. `replace`: the first file takes that photo's place, and
   * the old photo is erased in the same step that keeps the new one.
   */
  readonly pickPhotos: (
    day: LocalDate,
    files: ReadonlyArray<File | PhotoRetry>,
    shown: (result: PhotoIntakeResult) => boolean,
    fill?: ReadonlyArray<PhotoFill>,
    replace?: PhotoReplace,
  ) => void;
  /** The person erases a picked photo's place. The person is told when the device could not. */
  readonly erasePhoto: (id: string) => Promise<void>;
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

/**
 * The orders of a day's photos as far as this page holds them, with nothing asked: the reads, the attaches the server
 * took that a read may lack, and the ones still waiting on the device.
 */
const knownOrders = (client: QueryClient, owner: string, day: LocalDate): number[] =>
  [
    ...client
      .getQueriesData<Page<Photo>>({ queryKey: [photosList.name] })
      .flatMap(([, page]) => page?.items ?? []),
    ...[...appliedRows(), ...waitingRowsOf(owner)]
      .filter((row) => row.operation === "photos.attach")
      .map((row) => row.input as Partial<Photo>),
  ].flatMap((photo) => (photo.day === day && typeof photo.order === "number" ? [photo.order] : []));

const FIRST_WAIT = 1000;
const LONGEST_WAIT = 30_000;
/** How soon a window looks again when another window of the device is sending the person's writes. */
const ELSEWHERE_RECHECK_MS = 2000;
/** How long another window may be sending without finishing before this one takes over: a window the browser froze keeps the lock for ever. */
const STEAL_AFTER_MS = 30_000;
/** The longest a write waits for the device's store to keep it: past it the write is not kept and the person is told (`enqueue`). */
const STORE_ANSWER_MS = 5000;

export function SyncProvider({
  children,
  onChange,
  onWrite,
}: {
  readonly children: ReactNode;
  /**
   * The flush is over and the server changed something: read again, once, what the writes it applied touch (`appliedRows`)
   * and what the writes it refused touch (`refused`, their operations: the screen drew them and must go back to what the
   * server has). Resolves when the reads have landed.
   */
  readonly onChange: (refused: ReadonlyArray<string>) => Promise<void>;
  /** A write (its operation) is about to be kept: what is being read now of what it touches is out of date, drop it. */
  readonly onWrite: (operation: string) => Promise<void>;
}) {
  const viewer = useViewer();
  const owner = viewer.data?.id;
  const client = useQueryClient();
  const [unsupported, setUnsupported] = useState(false);
  /* the one timer of the next try (`retry-schedule.ts`), and the flush that is running: every call while one runs waits on it and hears its answer, so what follows an answer (the next try, the wait that doubles) is done once and not once for each call */
  const latestRun = useRef<() => void>(() => undefined);
  const [retry] = useState(() =>
    createRetrySchedule({
      first: FIRST_WAIT,
      longest: LONGEST_WAIT,
      run: () => latestRun.current(),
    }),
  );
  const running = useRef<Promise<FlushStop | undefined> | undefined>(undefined);
  /* the read that follows what the server changed: `run` waits for it, `sendAll` (a sign-out asking for the writes to be gone) does not */
  const refreshing = useRef<Promise<void>>(Promise.resolve());
  /* since when another window has been sending this person's writes with this one not having its turn */
  const busySince = useRef<number | undefined>(undefined);
  const photoScope = useRef<AbortController | null>(null);

  /* what the server applied is drawn for the person who made it: another person, or nobody, has none of it. What was kept
     for the person is not let go when this is drawn again for them: the page brought it back from the device (`persist.ts`) */
  useEffect(() => {
    releaseApplied((row) => row.owner !== owner);
  }, [owner]);

  /* the server turned this build away and the page could not be drawn again for it (it was a moment ago): the line that says the app is out of date is there, with its way to open it anew, as for a write that was stopped */
  useEffect(() => onUpdateHeld(() => setUnsupported(true)), []);

  /* what was put on the device one by one while a text was typed (by an app of before, or while there was no connection) is one record per field when the app opens, before anything is counted or sent */
  useEffect(() => {
    if (owner === undefined) return;
    // failure-policy: the rows stay as they are, and the next open puts them together; sending does not wait for it
    void compact(owner).catch(() => undefined);
  }, [owner]);

  const flushOnce = useCallback((): Promise<FlushStop | undefined> => {
    if (owner === undefined || !navigator.onLine) return Promise.resolve(undefined);
    if (running.current !== undefined) return running.current;
    const started = (async (): Promise<FlushStop> => {
      retry.cancel();
      let changed = false;
      const refused: Array<string> = [];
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
          rejected: (row, refusal) => {
            changed = true;
            refused.push(row.operation);
            // what the device could not do was told to PostHog where it was found; what the server refused is told here
            if (refusal instanceof ApiError) trackRejection(row.operation, refusal);
          },
          stopped: () => undefined,
        },
        { steal: stealing },
      );
      if (reason === "elsewhere") {
        /* another window of the device sends these writes (and tells this one what the server applied): look again soon */
        busySince.current ??= Date.now();
        retry.at(ELSEWHERE_RECHECK_MS);
        return reason;
      }
      busySince.current = undefined;
      /* what the server applied stays drawn over every read made before it (a cancelled one, one nobody has opened since, one that cannot be made now): a read that lands later holds it, and the write goes then */
      refreshing.current = (changed ? onChange(refused) : Promise.resolve()).then(() =>
        releaseApplied(reflected(client)),
      );
      if (reason === "idle") retry.reset();
      if (reason === "unreachable" || reason === "unreadable") retry.backoff();
      if (reason === "unsupported") setUnsupported(true);
      return reason;
    })().finally(() => {
      running.current = undefined;
    });
    running.current = started;
    return started;
  }, [owner, onChange, client, retry]);
  /** Sends what waits and reads again what the server changed; the answer comes when both are done. */
  const run = useCallback(async (): Promise<FlushStop | undefined> => {
    const reason = await flushOnce();
    await refreshing.current;
    return reason;
  }, [flushOnce]);
  latestRun.current = () => void run();

  useEffect(() => {
    void run();
    /* the reads that failed for want of a connection are read again when it is back, and on a schedule while they still fail */
    const rereading = rereadFailed(client, () => navigator.onLine);
    const again = () => {
      retry.reset();
      rereading.now();
      void run().then(async () => {
        if (behind(client) && onlineManager.isOnline()) {
          await onChange([]);
          releaseApplied(reflected(client));
        }
      });
    };
    /* a screen that was not open when the writes went up reads again when it opens: the writes the reads it holds lack are let go once every read has them */
    const unsubscribe = client.getQueryCache().subscribe((event) => {
      /* a read landed (its place in the order is taken by then: `orderReads` listens from before the app is drawn); one
         was dropped from the cache (a sign-out, or collected); a screen left a read: each can be the last that lacked a write */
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
      retry.cancel();
      rereading.stop();
      unsubscribe();
    };
  }, [run, client, onChange, retry]);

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
      reading = onChange([])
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

  const keepWrite = useCallback(
    async (operation: WriteName, keep: (owner: string) => Promise<void>): Promise<boolean> => {
      if (owner === undefined) return false;
      tellPersonMove();
      try {
        // not awaited: a read paused by no connection never settles, and the press must show at once
        void onWrite(operation);
        await keep(owner);
      } catch (error) {
        // the person has gone (a sign-out in this or another window, or the server's 403, let their store go and took the mark of who was here; another account signed in): nobody is left to tell, but this window still draws them, so it asks the server who is signed in and hears the login is over. Whoever is still here, with a store that fails or one that is not open yet, is told why this was not kept
        if (openStoreOf(owner) !== undefined || lastViewer()?.id === owner) {
          showToast({
            message: (error instanceof StoreSilent || error instanceof StoreClosed
              ? m.errors_store_silent
              : m.errors_device_full)(),
          });
          reportDeviceWriteFailure(operation, error);
        } else void client.invalidateQueries({ queryKey: ["whoami"] });
        return false;
      }
      return true;
    },
    [owner, onWrite, client],
  );

  const write = useCallback(
    async <Name extends WriteName>(
      operation: Name,
      input: WriteInput<Name>,
      key?: string,
    ): Promise<boolean> => {
      const kept = await keepWrite(operation, async (owner) => {
        await enqueue(owner, operation, input, key, STORE_ANSWER_MS);
        trackWrite(operation, input);
      });
      if (kept) void run();
      return kept;
    },
    [keepWrite, run],
  );
  const afterPhotos = useCallback(
    async (
      signal: AbortSignal,
      work: (
        outcome: (result: PhotoIntakeResult) => void,
        /* says at once how many of the outcomes so far did not get on; what comes after is told apart */
        tell: () => void,
      ) => Promise<void>,
      shown?: (result: PhotoIntakeResult) => boolean,
    ): Promise<void> => {
      let kept = false;
      let missed = 0;
      /* there is still somebody to tell, and writes to send for */
      const here = (): boolean =>
        !signal.aborted && owner !== undefined && openStoreOf(owner) !== undefined;
      const tell = (): void => {
        if (missed === 0 || !here()) return;
        showToast({ message: m.record_photo_reduce_failed({ count: missed }) });
        missed = 0;
      };
      try {
        await work((result) => {
          if ("input" in result) {
            void onWrite("photos.attach");
            kept = true;
            trackWrite("photos.attach", result.input);
          }
          if (!shown?.(result) && "why" in result) missed += 1;
        }, tell);
      } finally {
        tell();
        if (kept && here()) {
          // A running flush may have read an empty queue just before the final intake transaction committed.
          const active = running.current;
          if (active === undefined) void run();
          else
            void active.then((stop) => {
              if (stop === "idle" && !signal.aborted) void run();
            });
        }
      }
    },
    [owner, onWrite, run],
  );
  const resumePhotos = useEffectEvent((owner: string, signal: AbortSignal) => {
    void afterPhotos(signal, (outcome, tell) =>
      resumePhotoIntake(owner, STORE_ANSWER_MS, signal, outcome, tell, () => {
        /* a window behind another does not look: what it would say would pass with nobody there, and `front` looks */
        if (!signal.aborted && document.visibilityState === "visible") resumePhotos(owner, signal);
      }),
    );
  });
  useEffect(() => {
    if (owner === undefined) return;
    const scope = new AbortController();
    photoScope.current = scope;
    const look = (): void => resumePhotos(owner, scope.signal);
    // the launch looks wherever the window is
    look();
    /* a window that closed while it read a picked photo leaves its place turning here: looked at again as this one comes to
       the front, and as another window's place turns up beside this one (a pick that still goes on holds its places).
       Without Web Locks a pick that goes on cannot be told from a closed one, so only a launch looks */
    const front = (): void => {
      if (document.visibilityState === "visible") look();
    };
    let unwatch: (() => void) | undefined;
    if (typeof navigator.locks !== "undefined") {
      document.addEventListener("visibilitychange", front);
      unwatch = watchOthersPlaces(owner, front);
    }
    return () => {
      document.removeEventListener("visibilitychange", front);
      unwatch?.();
      photoScope.current = null;
      scope.abort();
    };
  }, [owner]);
  /* the places of picked photos are read from the app's opening on: a day draws them with its photos at once */
  useEffect(() => (owner === undefined ? undefined : watchPhotoSlots(owner)), [owner]);
  const pickPhotos = useCallback<Sync["pickPhotos"]>(
    (day, files, shown, fill) => {
      const signal = photoScope.current?.signal;
      if (owner === undefined || signal === undefined) return;
      tellPersonMove();
      void holdWhile(
        afterPhotos(
          signal,
          (outcome) =>
            pickPhotoIntake(
              owner,
              {
                date: { day, today: todayOf() },
                files,
                known: knownOrders(client, owner, day),
                ...(fill === undefined ? {} : { fill }),
              },
              STORE_ANSWER_MS,
              signal,
              outcome,
            ),
          shown,
        ),
      );
    },
    [owner, client, afterPhotos],
  );

  const erasePhoto = useCallback(
    async (id: string): Promise<void> => {
      if (owner === undefined) return;
      tellPersonMove();
      try {
        await erasePhotoSlot(owner, id, STORE_ANSWER_MS);
      } catch (error) {
        if (openStoreOf(owner) === undefined) return;
        showToast({
          message: (error instanceof StoreSilent || error instanceof StoreClosed
            ? m.errors_store_silent
            : m.errors_device_full)(),
        });
        reportDeviceWriteFailure("photos.slot", error);
      }
    },
    [owner],
  );
  const sendNow = useCallback(() => void run(), [run]);
  const sendAll = useCallback(
    (limit: number): Promise<void> => sendAllWithin(flushOnce, limit, ELSEWHERE_RECHECK_MS),
    [flushOnce],
  );
  const value = useMemo(
    () => ({ write, pickPhotos, erasePhoto, sendNow, sendAll, unsupported }),
    [write, pickPhotos, erasePhoto, sendNow, sendAll, unsupported],
  );
  return <SyncContext.Provider value={value}>{children}</SyncContext.Provider>;
}

export const useSync = (): Sync => {
  const value = useContext(SyncContext);
  if (value === undefined) throw new Error("useSync needs a SyncProvider");
  return value;
};
