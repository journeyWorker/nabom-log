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
import { Clock, Duration, Effect, Predicate } from "effect";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { runBrowser, tryPromise } from "../runtime/index.ts";
import { lastViewer, useViewer, viewerStays } from "~/shared/auth/index.ts";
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
  flush,
  forgetFailedSends,
  forgetWork,
  holdApplied,
  lineRested,
  onAppliedElsewhere,
  onPhotosMissed,
  openStoreOf,
  PhotoActionsContext,
  pickedRowsOf,
  pickPhotoIntake,
  placeOfAttach,
  refusedRowsOf,
  releaseApplied,
  resumePhotoIntake,
  StoreClosed,
  StoreSilent,
  sweepDropped,
  waitingRowsOf,
  watchCounted,
  watchOthersPlaces,
  watchPhotoSlots,
  wentUp,
  type FlushStop,
  type PhotoAttachInput,
  type PhotoReplace,
  type PhotoToMake,
} from "~/shared/outbox/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { holdWhile, onUpdateHeld } from "~/shared/pwa/index.ts";
import { showToast } from "~/shared/ui/index.ts";
import { tellPersonMove } from "~/shared/ui/motion/index.ts";
import { reportDeviceWriteFailure, trackRejection, trackWrite } from "~/shared/telemetry/index.ts";
import { newId } from "~/shared/lib/ids.ts";
import { PhotoUnreadable } from "~/shared/lib/image/index.ts";
import { usePhotoActionsOf } from "./photo-actions.ts";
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
   * Starts the provider reads in this event. Storage and reduction belong to the signed-in account. The files go after the
   * day's photos. `replace`: the first file takes that photo's place, and the old photo is erased in the same step that
   * keeps the new one. Gives back the ids the photos have from here on, in the order of the files.
   */
  readonly pickPhotos: (
    day: LocalDate,
    files: ReadonlyArray<File>,
    replace?: PhotoReplace,
  ) => ReadonlyArray<string>;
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
 * took that a read may lack, the ones still waiting on the device, and the ones the server refused, which keep their
 * places.
 */
const knownOrders = (client: QueryClient, owner: string, day: LocalDate): number[] =>
  [
    ...client
      .getQueriesData<Page<Photo>>({ queryKey: [photosList.name] })
      .flatMap(([, page]) => page?.items ?? []),
    ...[...appliedRows(), ...waitingRowsOf(owner), ...refusedRowsOf(owner)]
      .filter((row) => row.operation === "photos.attach")
      .map((row) => row.input),
  ].flatMap((photo) =>
    Predicate.hasProperty(photo, "day") &&
    photo.day === day &&
    Predicate.hasProperty(photo, "order") &&
    typeof photo.order === "number"
      ? [photo.order]
      : [],
  );

const FIRST_WAIT = Duration.seconds(1);
const LONGEST_WAIT = Duration.seconds(30);
/** How soon a window looks again when another window of the device is sending the person's writes. */
const ELSEWHERE_RECHECK = Duration.seconds(2);
/** How long another window may be sending without finishing before this one takes over: a window the browser froze keeps the lock for ever. */
const STEAL_AFTER = Duration.seconds(30);
/** The longest a write waits for the device's store to keep it: past it the write is not kept and the person is told (`enqueue`). */
const STORE_ANSWER = Duration.seconds(5);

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
  const [retry] = useState(() =>
    createRetrySchedule({
      first: Duration.toMillis(FIRST_WAIT),
      longest: Duration.toMillis(LONGEST_WAIT),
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
    return forgetWork;
  }, [owner]);

  /* the server turned this build away and the page could not be drawn again for it (it was a moment ago): the line that says the app is out of date is there, with its way to open it anew, as for a write that was stopped */
  useEffect(() => onUpdateHeld(() => setUnsupported(true)), []);

  /* what was put on the device one by one while a text was typed (by an app of before, or while there was no connection) is one record per field when the app opens, before anything is counted or sent */
  useEffect(() => {
    if (owner === undefined) return;
    // failure-policy: the rows stay as they are, and the next open puts them together; sending does not wait for it
    void compact(owner).catch(() => undefined);
    // failure-policy: files left on the device a while longer; the next open looks again
    void sweepDropped(owner).catch(() => undefined);
  }, [owner]);

  const flushOnce = useCallback((): Promise<FlushStop | undefined> => {
    if (owner === undefined || !navigator.onLine) return Promise.resolve(undefined);
    if (running.current !== undefined) return running.current;
    const started = runBrowser(
      Effect.gen(function* () {
        retry.cancel();
        let changed = false;
        const refused: Array<string> = [];
        const now = yield* Clock.currentTimeMillis;
        /* the window that sends has not finished in `STEAL_AFTER`: this one sends in its place */
        const stealing =
          busySince.current !== undefined &&
          now - busySince.current > Duration.toMillis(STEAL_AFTER);
        const reason = yield* tryPromise(() =>
          flush(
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
              maySend: () => viewerStays(owner),
            },
            { steal: stealing },
          ),
        );
        if (reason === "elsewhere") {
          /* another window of the device sends these writes (and tells this one what the server applied): look again soon */
          busySince.current ??= yield* Clock.currentTimeMillis;
          retry.at(Duration.toMillis(ELSEWHERE_RECHECK));
          return reason;
        }
        busySince.current = undefined;
        lineRested();
        /* what the server applied stays drawn over every read made before it (a cancelled one, one nobody has opened since, one that cannot be made now): a read that lands later holds it, and the write goes then */
        refreshing.current = (changed ? onChange(refused) : Promise.resolve()).then(() =>
          releaseApplied(reflected(client)),
        );
        switch (reason) {
          case "idle":
            retry.reset();
            break;
          case "unreachable":
          case "unreadable":
            retry.backoff();
            break;
          case "unsupported":
            setUnsupported(true);
            break;
          /* the end of a session is `app/session.ts`'s */
          case "signed-out":
            break;
          default:
            reason satisfies never;
        }
        return reason;
      }).pipe(
        Effect.ensuring(
          Effect.sync(() => {
            running.current = undefined;
          }),
        ),
        Effect.catchTag("BrowserOperationError", (err) => Effect.die(err.cause)),
      ),
    );
    running.current = started;
    return started;
  }, [owner, onChange, client, retry]);
  /** Sends what waits and reads again what the server changed; the answer comes when both are done. */
  const run = useCallback(
    (): Promise<FlushStop | undefined> =>
      runBrowser(
        Effect.gen(function* () {
          const reason = yield* tryPromise(flushOnce);
          yield* tryPromise(() => refreshing.current);
          return reason;
        }).pipe(Effect.catchTag("BrowserOperationError", (err) => Effect.die(err.cause))),
      ),
    [flushOnce],
  );
  /* a try that comes due sends as the last commit would: for the person who is signed in now */
  useLayoutEffect(() => retry.onDue(() => void run()), [retry, run]);

  useEffect(() => {
    void run();
    /* the reads that failed for want of a connection are read again when it is back, and on a schedule while they still fail */
    const rereading = rereadFailed(client, () => navigator.onLine);
    const again = () => {
      retry.reset();
      rereading.now();
      void runBrowser(
        Effect.gen(function* () {
          yield* tryPromise(run);
          if (behind(client) && onlineManager.isOnline()) {
            yield* tryPromise(() => onChange([]));
            releaseApplied(reflected(client));
          }
        }).pipe(Effect.catchTag("BrowserOperationError", (err) => Effect.die(err.cause))),
      );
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
    window.addEventListener("offline", forgetFailedSends);
    document.addEventListener("visibilitychange", visible);
    return () => {
      window.removeEventListener("online", back);
      window.removeEventListener("online", again);
      window.removeEventListener("offline", forgetFailedSends);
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
      const place = placeOfAttach(row);
      if (place !== undefined && pickedRowsOf(owner).some((photo) => photo.id === place.id))
        wentUp(place.day, place.id, place.order);
      holdApplied(row);
      refresh();
    });
  }, [owner, onChange, client]);

  /** The person is told that the device did not keep what they did, and why. */
  const tellUnkept = useCallback((error: unknown): void => {
    showToast({
      message: (error instanceof PhotoUnreadable
        ? m.record_photo_why_read
        : error instanceof StoreSilent || error instanceof StoreClosed
          ? m.errors_store_silent
          : m.errors_device_full)(),
    });
  }, []);
  const keep = useCallback(
    (operation: string, work: (owner: string) => Promise<void>): Promise<boolean> =>
      runBrowser(
        Effect.gen(function* () {
          if (owner === undefined) return false;
          tellPersonMove();
          return yield* tryPromise(() => work(owner)).pipe(
            Effect.as(true),
            Effect.catchTag("BrowserOperationError", (err) => {
              const error = err.cause;
              // the person has gone (a sign-out in this or another window, or the server's 403, let their store go and took the mark of who was here; another account signed in): nobody is left to tell, but this window still draws them, so it asks the server who is signed in and hears the login is over. Whoever is still here, with a store that fails or one that is not open yet, is told why this was not kept
              if (openStoreOf(owner) !== undefined || lastViewer()?.id === owner) {
                tellUnkept(error);
                reportDeviceWriteFailure(operation, error);
              } else void client.invalidateQueries({ queryKey: ["whoami"] });
              return Effect.succeed(false);
            }),
          );
        }),
      ),
    [owner, client, tellUnkept],
  );

  const write = useCallback(
    <Name extends WriteName>(
      operation: Name,
      input: WriteInput<Name>,
      key?: string,
    ): Promise<boolean> =>
      runBrowser(
        Effect.gen(function* () {
          const kept = yield* tryPromise(() =>
            keep(operation, (mine) =>
              runBrowser(
                Effect.gen(function* () {
                  // not awaited: a read paused by no connection never settles, and the press must show at once
                  void onWrite(operation);
                  yield* tryPromise(() =>
                    enqueue(mine, operation, input, key, Duration.toMillis(STORE_ANSWER)),
                  );
                  trackWrite(operation, input);
                }).pipe(Effect.catchTag("BrowserOperationError", (err) => Effect.die(err.cause))),
              ),
            ),
          );
          if (kept) void run();
          return kept;
        }).pipe(Effect.catchTag("BrowserOperationError", (err) => Effect.die(err.cause))),
      ),
    [keep, onWrite, run],
  );
  /* a photo that did not get on is said by the app bar; while the large view is over it, by a toast, once for a batch */
  useEffect(
    () =>
      onPhotosMissed((count) => showToast({ message: m.record_photo_reduce_failed({ count }) })),
    [],
  );
  /** Sends what was just put on the device by a transaction of its own. */
  const sendKept = useCallback((): void => {
    // A running flush may have read an empty queue just before that transaction committed.
    const active = running.current;
    if (active === undefined) void run();
    else
      void active.then((stop) => {
        if (stop === "idle") void run();
      });
  }, [run]);
  /** Runs an intake (`work`), and sends what it put on the line once it is over. */
  const afterPhotos = useCallback(
    (
      signal: AbortSignal,
      work: (onLine: (input: PhotoAttachInput) => void) => Promise<void>,
    ): Promise<void> => {
      let kept = false;
      return runBrowser(
        tryPromise(() =>
          work((input) => {
            void onWrite("photos.attach");
            kept = true;
            trackWrite("photos.attach", input);
          }),
        ).pipe(
          Effect.ensuring(
            Effect.sync(() => {
              if (
                kept &&
                !signal.aborted &&
                owner !== undefined &&
                openStoreOf(owner) !== undefined
              )
                sendKept();
            }),
          ),
          Effect.catchTag("BrowserOperationError", (err) => Effect.die(err.cause)),
        ),
      );
    },
    [owner, onWrite, sendKept],
  );
  /* a look comes long after its effect ran (the window in front again, a place let go): it takes what the last commit made */
  const latestAfterPhotos = useRef(afterPhotos);
  useLayoutEffect(() => {
    latestAfterPhotos.current = afterPhotos;
  });
  useEffect(() => {
    if (owner === undefined) return;
    const scope = new AbortController();
    photoScope.current = scope;
    const look = (): void =>
      void latestAfterPhotos.current(scope.signal, (onLine) =>
        resumePhotoIntake(owner, Duration.toMillis(STORE_ANSWER), scope.signal, onLine, () => {
          /* a window behind another does not look: `front` does as it comes to the front */
          if (!scope.signal.aborted && document.visibilityState === "visible") look();
        }),
      );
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
  /* what another window did with photos picked here is not counted among the ones that go up */
  useEffect(() => (owner === undefined ? undefined : watchCounted(owner)), [owner]);
  const send = useCallback(
    (operation: WriteName): void => {
      void onWrite(operation);
      sendKept();
    },
    [onWrite, sendKept],
  );
  /* resolves once the pick is over: every photo of it is on the line, or is not and says so */
  const takePhotos = useCallback(
    (day: LocalDate, photos: ReadonlyArray<PhotoToMake>, replace?: PhotoReplace): Promise<void> => {
      const signal = photoScope.current?.signal;
      if (owner === undefined || signal === undefined) {
        replace?.done("unchanged");
        return Promise.resolve();
      }
      tellPersonMove();
      let told = false;
      const unkept = (error: unknown): void => {
        // one press is answered once, however many of its files could not be kept
        if (!told) tellUnkept(error);
        told = true;
      };
      const known = knownOrders(client, owner, day);
      const pick = { date: { day, today: todayOf() }, photos, known, replace };
      return holdWhile(
        afterPhotos(signal, (onLine) =>
          pickPhotoIntake(owner, pick, Duration.toMillis(STORE_ANSWER), signal, {
            onLine,
            unkept,
            detached: () => send("photos.detach"),
          }),
        ),
      );
    },
    [owner, client, afterPhotos, tellUnkept, send],
  );
  const pickPhotos = useCallback<Sync["pickPhotos"]>(
    (day, files, replace) => {
      const photos = files.map((file) => ({ id: newId("pho"), file }));
      void takePhotos(day, photos, replace);
      return photos.map((photo) => photo.id);
    },
    [takePhotos],
  );
  const photoActions = usePhotoActionsOf({
    owner,
    keep,
    send,
    write,
    makeAgain: takePhotos,
    within: Duration.toMillis(STORE_ANSWER),
  });
  const sendNow = useCallback(() => void run(), [run]);
  const sendAll = useCallback(
    (limit: number): Promise<void> =>
      sendAllWithin(flushOnce, limit, Duration.toMillis(ELSEWHERE_RECHECK)),
    [flushOnce],
  );
  const value = useMemo(
    () => ({ write, pickPhotos, sendNow, sendAll, unsupported }),
    [write, pickPhotos, sendNow, sendAll, unsupported],
  );
  return (
    <SyncContext.Provider value={value}>
      <PhotoActionsContext.Provider value={photoActions}>{children}</PhotoActionsContext.Provider>
    </SyncContext.Provider>
  );
}

export const useSync = (): Sync => {
  const value = useContext(SyncContext);
  if (value === undefined) throw new Error("useSync needs a SyncProvider");
  return value;
};
