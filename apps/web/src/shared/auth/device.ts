/**
 * What the device itself remembers about who is signed in (decisions D27). Two marks, both in `localStorage`:
 *
 * - the last viewer: the person the server last said is signed in. With no connection the app opens that person's
 *   screen; the server's answer decides later (it says no, and the mark and everything read for them are let go,
 *   `forget.ts`). No mark means the login screen opens, with or without a connection.
 * - the sign-out waiting: a sign-out that could not reach the server. The cookie is the server's and the device cannot
 *   delete it, so until the server has signed out no other request leaves (`settleLogout`, which the gate of
 *   `shared/api` calls before every request).
 */
import type { Whoami } from "@nabom/contract";
import { Effect, Result, Schema } from "effect";
import { useSyncExternalStore } from "react";
import { REQUEST_TIMEOUT_MS, withTimeout } from "../api/call.ts";
import { whenIdle } from "../pwa/in-flight.ts";
import { registerServiceWorker } from "../pwa/index.ts";
import {
  encodeJsonSync,
  fetchEffect,
  nowMillis,
  runBrowser,
  tryPromise,
} from "../runtime/index.ts";
import { reportHandled } from "../telemetry/index.ts";

const VIEWER = "nabom.lastViewer";
const LOGOUT_WAITING = "nabom.logoutWaiting";
const LOGOUT_EVENT = "nabom:logout-waiting";

const notify = (): void => {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(LOGOUT_EVENT));
};

const read = (key: string): string | null => {
  try {
    return localStorage.getItem(key);
  } catch (error) {
    // a browser that keeps nothing for a page refuses with `SecurityError`
    reportHandled("device-storage", error, ["SecurityError"]);
    return null;
  }
};

const decodeViewer = Schema.decodeUnknownResult(
  Schema.fromJsonString(
    Schema.Struct({ id: Schema.String, name: Schema.String, operator: Schema.Boolean }),
  ),
);

/** The person this device last had signed in, as the server last told it; none when the device has let them go. */
export const lastViewer = (): Whoami | undefined => {
  const raw = read(VIEWER);
  if (raw === null) return undefined;
  const decoded = decodeViewer(raw);
  return Result.isSuccess(decoded) ? decoded.success : undefined;
};

/**
 * The person this window draws: the one the mark named as this window put it, or found it, and has not seen it go. None
 * after this window let them go, and none on a device whose storage keeps no marks.
 */
let drawn: string | undefined;
/** This window has seen a mark, so the device's storage keeps them: from here on a mark that is not there was taken. */
let marksKept = false;

const draw = (id: string | undefined): void => {
  drawn = id;
  marksKept ||= id !== undefined;
};

export const rememberViewer = (viewer: Whoami): void => {
  try {
    localStorage.setItem(VIEWER, encodeJsonSync(viewer));
    draw(viewer.id);
  } catch {
    // failure-policy: the mark is what lets a closed app open with no connection; without it the next open asks the server
  }
};

export const forgetViewer = (): void => {
  drawn = undefined;
  try {
    localStorage.removeItem(VIEWER);
  } catch {
    // failure-policy: nothing to take back when the store cannot be written
  }
};

let reopening = false;

/** Opens the app anew, as whoever the mark names now. What is being put on the device for the person drawn is not cut (D82). */
const reopen = (): void => {
  if (reopening) return;
  reopening = true;
  // only the current entry of the history is replaced: the page left behind can be brought back from the back/forward cache, still drawing them
  window.addEventListener("pageshow", (event) => {
    if (event.persisted) window.location.replace("/");
  });
  // a step later: what the caller begins in this one to keep on the device, or to take off it, is waited for too
  queueMicrotask(() => void whenIdle().then(() => window.location.replace("/")));
};

/**
 * Whether the mark names another account than the one this window draws: another window signed it in, and the cookie this
 * window would send with is theirs. The app is then opened anew.
 */
export const viewerReplaced = (): boolean => {
  const now = lastViewer()?.id;
  if (drawn === undefined || now === undefined || now === drawn) return false;
  reopen();
  return true;
};

/** The account this window draws, which is not the mark's once another one has the browser (`viewerReplaced`). */
export const drawnViewer = (): string | undefined => drawn;

/**
 * Whether this window may still send what `owner` wrote: the mark still names them. Not when it names another, nor when it
 * was taken, which is also how it stands while another account is signing in.
 */
export const viewerStays = (owner: string): boolean => {
  if (viewerReplaced()) return false;
  const now = lastViewer()?.id;
  return now === owner || (now === undefined && !marksKept);
};

/**
 * Calls `look` when the mark of who is signed in may have changed in another window: at the browser's storage event, and
 * as the window wakes, comes to the front, comes back from the back/forward cache or has its connection again (a window
 * the browser froze or put away is sent no storage event). Returns the way to stop.
 */
const watchMark = (look: () => void): (() => void) => {
  const stored = (event: StorageEvent): void => {
    if (event.key === null || event.key === VIEWER) look();
  };
  const front = (): void => {
    if (document.visibilityState === "visible") look();
  };
  window.addEventListener("storage", stored);
  window.addEventListener("pageshow", look);
  window.addEventListener("online", look);
  document.addEventListener("resume", look);
  document.addEventListener("visibilitychange", front);
  return () => {
    window.removeEventListener("storage", stored);
    window.removeEventListener("pageshow", look);
    window.removeEventListener("online", look);
    document.removeEventListener("resume", look);
    document.removeEventListener("visibilitychange", front);
  };
};

/**
 * `listener` is called when another window of the device took the mark of who was signed in (a sign-out, the server's
 * 403, a login that ended), which this window, still drawing them, did not hear from the server. A mark that names
 * another account instead opens the app anew (`viewerReplaced`). Returns the way to stop.
 */
export const onViewerForgotten = (listener: () => void): (() => void) => {
  if (drawn === undefined) draw(lastViewer()?.id);
  return watchMark(() => {
    if (drawn === undefined || viewerReplaced() || lastViewer() !== undefined) return;
    drawn = undefined;
    listener();
  });
};

/**
 * `listener` is called when another window of the device put the mark of who is signed in (a login), which this window,
 * with none, did not hear from the server. Returns the way to stop.
 */
export const onViewerTaken = (listener: () => void): (() => void) => {
  if (drawn === undefined) draw(lastViewer()?.id);
  return watchMark(() => {
    if (drawn !== undefined) return;
    draw(lastViewer()?.id);
    if (drawn !== undefined) listener();
  });
};

/** A sign-out is waiting for the server. */
export const logoutWaiting = (): boolean => read(LOGOUT_WAITING) !== null;

const setLogoutWaiting = (waiting: boolean): void => {
  try {
    if (waiting) localStorage.setItem(LOGOUT_WAITING, String(nowMillis()));
    else localStorage.removeItem(LOGOUT_WAITING);
  } catch {
    // failure-policy: the sign-out is then only as waiting as the page that asked for it
  }
  notify();
};

const subscribe = (listener: () => void): (() => void) => {
  window.addEventListener(LOGOUT_EVENT, listener);
  window.addEventListener("storage", listener);
  return () => {
    window.removeEventListener(LOGOUT_EVENT, listener);
    window.removeEventListener("storage", listener);
  };
};

/** A sign-out made in this window is being asked of the server for the first time: whether it has to wait is not known yet. */
let asking = false;

/** Whether the screens say that a sign-out waits: the server was asked for it and has not heard it. One that is only on its way is not said, so with a connection nothing is drawn for the moment the answer takes. */
export const useLogoutWaiting = (): boolean =>
  useSyncExternalStore(
    subscribe,
    () => logoutWaiting() && !asking,
    () => false,
  );

/**
 * The server's own sign-out. It is done when the server answered at all but for a failure of its own. It waits for the
 * answer no longer than any request does (`REQUEST_TIMEOUT_MS`): every other request waits for this one, so one that is
 * never answered would hold them all.
 */
const signOutOnServer = (): Promise<boolean> =>
  runBrowser(
    Effect.gen(function* () {
      // the browser knows it has no connection: asking would only fail, and nothing else may leave in the meantime
      if (!navigator.onLine) return false;
      const response = yield* tryPromise(() =>
        withTimeout(REQUEST_TIMEOUT_MS, undefined, (signal) =>
          runBrowser(
            fetchEffect("/api/auth/sign-out", {
              method: "POST",
              credentials: "same-origin",
              signal,
            }).pipe(Effect.catchTag("BrowserFetchError", ({ cause }) => Effect.die(cause))),
          ),
        ),
      );
      if (response.status >= 500) return false;
      // the server's answer clears what the browser kept of the origin, the worker and the app's files with it: they are asked for again now, so the files are kept again while the next person signs in
      registerServiceWorker();
      return true;
    }).pipe(
      Effect.catchTag("BrowserOperationError", ({ cause }) =>
        Effect.sync(() => {
          // no connection or no answer in time: the sign-out waits and is asked again
          reportHandled("sign-out", cause, ["TypeError", "TimeoutError", "AbortError"]);
          return false;
        }),
      ),
    ),
  );

let settling: Promise<boolean> | undefined;

/**
 * What has to hold before anything is sent. A sign-out that is waiting is finished first, and the mark must not name
 * another account than the one this window draws (`viewerReplaced`). False while the server cannot be reached for the
 * sign-out, or once another account has the browser: the request that asked must not go.
 */
export const settleLogout = (): Promise<boolean> =>
  runBrowser(
    Effect.gen(function* () {
      if (logoutWaiting()) {
        const current = (settling ??= signOutOnServer()
          .then((done) => {
            if (done) setLogoutWaiting(false);
            return done;
          })
          .finally(() => {
            settling = undefined;
          }));
        const done = yield* tryPromise(() => current).pipe(
          Effect.catchTag("BrowserOperationError", ({ cause }) => Effect.die(cause)),
        );
        if (!done) return false;
      }
      // asked last, after anything that was waited for: the request leaves right after this
      return !viewerReplaced();
    }),
  );

/**
 * Signs out on the server, now if it can be reached and when it can be if not. The wait is put down first, so no
 * other request goes out in between. `pending` is a sign-out the server has not heard yet. Pressed in a window another
 * account has taken over, the server is not asked and nothing is left waiting: the cookie is theirs.
 */
export const startLogout = (): Promise<"done" | "pending"> =>
  runBrowser(
    Effect.gen(function* () {
      if (viewerReplaced()) return "done" as const;
      return yield* Effect.acquireUseRelease(
        Effect.sync(() => {
          asking = true;
          setLogoutWaiting(true);
        }),
        () =>
          tryPromise(() => settleLogout()).pipe(
            Effect.catchTag("BrowserOperationError", ({ cause }) => Effect.die(cause)),
            Effect.map((done): "done" | "pending" => (done ? "done" : "pending")),
          ),
        () =>
          Effect.sync(() => {
            asking = false;
            notify();
          }),
      );
    }),
  );
