/**
 * The app brings itself up to date (D82): the person does not update it and is not asked to. What is kept of the app
 * on the device (its frame, `register-sw.ts`) is a worker of one build; a newer build's worker installs and waits, and
 * it is the page that tells it to take over, when that costs the person nothing.
 *
 * - It looks for a new build whenever the app is seen (the page comes to the front) and every ten minutes while it
 *   stays there.
 * - A worker that waits takes over at once and the page is drawn again from it, unless the person is in the middle of
 *   something: a field with the focus, a finger down (a drag, a press), a photo being made smaller or a text being put
 *   on the device (`in-flight.ts`). Then it waits for the field to be left, the finger to be lifted, or the app to
 *   go to the back, and takes over then; what is being kept on the device is waited for even at the back: a write is
 *   never cut.
 * - The page is not drawn again for an update twice in 30 seconds (D84): a worker that waits, or one that has taken over
 *   under the page, just after the page was drawn again for the one before it, is left until the rest of that time is over.
 * - The server turning the app away as too old (`CLIENT_UNSUPPORTED`) does not wait for a field to be left or a finger to
 *   be lifted: the new build is fetched and the page is drawn again at once (`updateNow`), but not while something is being
 *   kept on the device: a write is never cut.
 * - A window that heard nothing of it (at the back, frozen) finds its worker changed (`controllerchange`) or a chunk of its
 *   own build gone (`vite:preloadError`): the first draws the page again like any update, once nothing of the person's
 *   is under it; the second at once, like the server turning the build away.
 * - A build that could not be looked for though there is a connection, a newer build's worker that was given up as it
 *   installed, and one that was still installing as the app went to the back are told (`update-report.ts`).
 * - A sign-out clears the worker and the page asks for a new one, which is another registration: it is the one kept
 *   from then on.
 *
 * What is written is not lost by drawing the page again: the writes that wait to be sent are in the device's store
 * (IndexedDB) and the drafts are kept with them, and the page is not drawn again while one is being put there. The worker does not claim the open pages (`clients.claim`): a new
 * worker serving files to a page that was drawn from the old build would be asked for names that changed, so the page
 * is drawn again by `reload` after the new worker is active, and it is the new worker's files it loads.
 */
import { Data, Duration, Effect } from "effect";
import {
  afterDelay,
  everyInterval,
  fromEventCallback,
  nowMillis,
  runBrowser,
  tryPromise,
} from "../runtime/index.ts";
import { RELOAD_GAP_MS, RELOADED_KEY } from "./boot-guard.ts";
import { isInFlight, onAllEnded, whenIdle } from "./in-flight.ts";
import { isSpareOnItsWay, takeSpareFailure } from "./spare-load.ts";
import {
  registrationLater,
  tellAskFailed,
  tellUpdateFailed,
  type WatchedInstall,
  watchInstall,
} from "./update-report.ts";

const CHECK_EVERY = Duration.minutes(10);

/** How often the app looks for a new build while it is in front of the person. */
export const CHECK_EVERY_MS = Duration.toMillis(CHECK_EVERY);

/** A field a person writes in; a button, a box to tick or a file field is not writing. */
const WRITING =
  'input:not([type="checkbox"]):not([type="radio"]):not([type="button"]):not([type="submit"]):not([type="file"]):not([type="range"]), textarea, [contenteditable=""], [contenteditable="true"]';

/** Whether a person is in the middle of writing in the page: a field has the focus. */
export const isWriting = (page: Document = document): boolean => {
  const held = page.activeElement;
  return held instanceof HTMLElement && held.matches(WRITING);
};

let pressed = false;
let listening = false;

/** What the page needs to hear to know a finger is down (a drag, a press that may be a drag). */
const listenForFingers = (): void => {
  if (listening) return;
  listening = true;
  const down = (): void => {
    pressed = true;
  };
  const up = (): void => {
    pressed = false;
  };
  document.addEventListener("pointerdown", down, true);
  for (const type of ["pointerup", "pointercancel", "touchend", "touchcancel"])
    document.addEventListener(type, up, true);
};

/**
 * The person is doing something that drawing the page again would cut: writing, a finger down (neither counts while the
 * app is at the back), or something being kept on the device (which counts wherever the app is).
 */
export const isBusy = (): boolean =>
  isInFlight() || (document.visibilityState !== "hidden" && (pressed || isWriting()));

/** How long (ms) the page may not be drawn again by itself yet, having been drawn again a moment ago (D84). 0: it may. */
const heldFor = (): number => {
  try {
    const since = nowMillis() - Number(sessionStorage.getItem(RELOADED_KEY));
    // a moment that is still to come (the device's clock was put back) holds nothing: it could hold for days
    return since >= 0 && since < RELOAD_GAP_MS ? RELOAD_GAP_MS - since : 0;
  } catch {
    // failure-policy: a page that cannot keep the time is not drawn again for an update more than the browser lets it
    return 0;
  }
};

const reload = (): void => {
  try {
    sessionStorage.setItem(RELOADED_KEY, String(nowMillis()));
  } catch {
    // failure-policy: see `heldFor`
  }
  location.reload();
};

/** Tells a waiting worker to take over and draws the page again once it is the active one. */
const takeOver = (waiting: ServiceWorker): void => {
  if (waiting.state === "activated") {
    reload();
    return;
  }
  waiting.addEventListener("statechange", () => {
    if (waiting.state === "activated") reload();
  });
  waiting.postMessage({ type: "SKIP_WAITING" });
};

/** Waits for the worker that is installing to be installed (waiting), or for it to be given up. */
const installed = (
  registration: ServiceWorkerRegistration,
): Effect.Effect<ServiceWorker | undefined> => {
  if (registration.waiting !== null) return Effect.succeed(registration.waiting);
  const coming = registration.installing;
  if (coming === null) return Effect.succeed(undefined);
  return fromEventCallback<ServiceWorker | undefined>((resolve) => {
    const onState = (): void => {
      if (coming.state === "installed") {
        coming.removeEventListener("statechange", onState);
        resolve(registration.waiting ?? coming);
      } else if (coming.state === "redundant") {
        coming.removeEventListener("statechange", onState);
        resolve(undefined);
      }
    };
    coming.addEventListener("statechange", onState);
    return () => coming.removeEventListener("statechange", onState);
  });
};

/** Asks the server for a newer build. */
const lookForEffect = (registration: ServiceWorkerRegistration): Effect.Effect<void> =>
  tryPromise(() => registration.update()).pipe(
    Effect.catchTag("BrowserOperationError", ({ cause }) =>
      Effect.sync(() => {
        // failure-policy: a build that could not be looked for is told, and looked for again the next time the app is seen; the page goes on with the build it has
        void tellAskFailed("check", cause, registration);
      }),
    ),
  );

const heldEvents = new EventTarget();
const HELD_EVENT = "held";

/** `listener` is told when the server turned the build away and the page was not drawn again for it (it was drawn again for this a moment ago): the person is the one to open the app anew. */
export const onUpdateHeld = (listener: () => void): (() => void) => {
  heldEvents.addEventListener(HELD_EVENT, listener);
  return () => heldEvents.removeEventListener(HELD_EVENT, listener);
};

const update = (): Promise<void> =>
  runBrowser(
    Effect.gen(function* () {
      yield* tryPromise(() => whenIdle()).pipe(
        Effect.catchTag("BrowserOperationError", ({ cause }) => Effect.die(cause)),
      );
      if (!("serviceWorker" in navigator)) {
        reload();
        return;
      }
      const registration = yield* tryPromise(() => navigator.serviceWorker.getRegistration()).pipe(
        Effect.catchTag("BrowserOperationError", ({ cause }) => Effect.die(cause)),
      );
      if (registration === undefined) {
        reload();
        return;
      }
      // not looked for, the page is drawn again from what the worker has, which a worker that is newer than the page already holds
      yield* lookForEffect(registration);
      const waiting = yield* installed(registration);
      if (waiting === undefined) {
        reload();
        return;
      }
      takeOver(waiting);
    }),
  );

/** The update that was asked for and is on its way: a server that turns every request away asks again and again, and it is one update. */
let updating: Promise<void> | undefined;

/**
 * The server says this build is too old for it: the new build is fetched and the page is drawn again, with no question
 * and without waiting for the person to leave a field or lift a finger. What is being kept on the device is not cut
 * (a photo being made smaller, a text or a restore being put there: `in-flight.ts`, D82): the page is drawn again when
 * it is kept, and what the server turned away in the meantime waits in the outbox and goes up from the new build. A page
 * that was drawn again for this a moment ago is left as it is, and says so (`onUpdateHeld`): a build that is turned away
 * again and again must not loop.
 */
export const updateNow = (): Promise<void> => {
  if (!import.meta.env.PROD) return Promise.resolve();
  if (heldFor() > 0) {
    heldEvents.dispatchEvent(new Event(HELD_EVENT));
    return Promise.resolve();
  }
  updating ??= update().finally(() => {
    updating = undefined;
  });
  return updating;
};

/** The registration the page keeps up to date: a sign-out clears the worker and the page asks for a new one, which is another registration. */
let watching: ServiceWorkerRegistration | undefined;
/** The page was drawn from a build older than the worker that is active now: it is drawn again as soon as nothing of the person's is under it. */
let drawnFromOlder = false;
let pageListening = false;

/** The install of the newer build's worker, while it goes on. */
let install: WatchedInstall | undefined;

const look = (): void => {
  if (watching !== undefined) void runBrowser(lookForEffect(watching));
};

/** Looks again at what the gap between two updates held back (`heldFor`), once it is over. */
let cancelLater: (() => void) | undefined;

/* a build that waits takes over when nothing of the person's is under the page; otherwise it is asked again when the busy thing ends, or when the page may be drawn again */
const settle = (): void => {
  // a worker that waits for a worker that is active is a newer build; the first install is installed and not yet active, and takes over by itself
  const waiting = watching === undefined || watching.active === null ? null : watching.waiting;
  if ((!drawnFromOlder && waiting === null) || isBusy()) return;
  const held = heldFor();
  if (held > 0) {
    cancelLater?.();
    cancelLater = afterDelay(Duration.millis(held), settle);
    return;
  }
  if (drawnFromOlder) reload();
  else if (waiting !== null) takeOver(waiting);
};
const settleSoon = (): void => {
  afterDelay(Duration.zero, settle);
};

/**
 * The person asks for the app anew (the line of `onUpdateHeld`). A build that waits takes over now, whatever time is left
 * of the gap: that is for what the app does by itself, and the page alone drawn again would be of the old build once more.
 */
export const openAnew = (): void => {
  if (watching !== undefined && watching.active !== null && watching.waiting !== null)
    takeOver(watching.waiting);
  else location.reload();
};

/** What the page hears whichever registration it keeps: the page seen again, what held the update back ended, the worker that serves it changed. */
const listenOnPage = (): void => {
  if (pageListening) return;
  pageListening = true;
  listenForFingers();
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") look();
    else install?.interrupted();
    settle();
  });
  // the field is left or the finger is lifted, or the last thing being kept on the device is kept: what held the update back has ended
  document.addEventListener("focusout", settleSoon, true);
  onAllEnded(settleSoon);
  for (const type of ["pointerup", "pointercancel", "touchend", "touchcancel"])
    document.addEventListener(type, settleSoon, true);
  // another window of the app told the worker to take over while this one was at the back or frozen and heard nothing of it: this page is of the older build
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (navigator.serviceWorker.controller === null) return;
    drawnFromOlder = true;
    settle();
  });
  everyInterval(CHECK_EVERY, () => {
    if (document.visibilityState === "visible") look();
  });
};

/** The browser gave a worker up before it was installed, and says so by its state only. */
class WorkerGivenUp extends Data.TaggedError("WorkerGivenUp")<{ readonly message: string }> {}

const givenUp = (registration: ServiceWorkerRegistration, update: boolean): Promise<void> =>
  runBrowser(
    Effect.gen(function* () {
      const now = yield* tryPromise(() => registrationLater());
      // a sign-out takes the registration away with all its workers: that is no failure. A failed update leaves its registration; a first install that failed leaves none
      if (now !== registration && (update || now !== undefined)) return;
      yield* tryPromise(() =>
        tellUpdateFailed(
          "install",
          new WorkerGivenUp({ message: "a worker was given up as it installed" }),
        ),
      );
    }).pipe(Effect.catchTag("BrowserOperationError", ({ cause }) => Effect.die(cause))),
  );

const followed = new WeakSet<ServiceWorker>();

/** Hears how the install of the registration's coming worker ends. */
const follow = (registration: ServiceWorkerRegistration): void => {
  const coming = registration.installing;
  if (coming === null || followed.has(coming)) return;
  followed.add(coming);
  // the first install is not an update: nothing was drawn from an older build
  const update = registration.active !== null;
  if (update) install = watchInstall();
  let installing = true;
  coming.addEventListener("statechange", () => {
    if (installing) {
      installing = false;
      install?.ended();
      install = undefined;
      if (coming.state === "redundant") void givenUp(registration, update);
    }
    if (coming.state === "installed") settle();
    /* a page no worker controls (the first open after an install) lets a newer worker take over by itself: it has no waiting, and the page is drawn again when it is active */
    if (coming.state === "activated" && update) {
      drawnFromOlder = true;
      settle();
    }
  });
};

/** Keeps the registration's build up to date for as long as the page lives; a registration that is another one than before (after a sign-out) is kept from then on. */
export const keepUpToDate = (registration: ServiceWorkerRegistration): void => {
  if (watching === registration) return;
  watching = registration;
  listenOnPage();

  registration.addEventListener("updatefound", () => follow(registration));
  // one that another page of the app began, before this one opened, is not said by `updatefound` again
  follow(registration);

  // a build that was already waiting when the page opened, and one to look for now
  settle();
  look();
};

let listeningForChunks = false;

/**
 * A file of the page's build that is not there any more (the page is older than the files the server has: its chunk's
 * name was changed by a newer build, and what is answered for the name is the app's own page): the page is drawn again
 * from the newer build at once, as when the server turns the build away. The error never goes on to who asked for the
 * file: the router reloads the page by itself for a screen's (`lazyRouteComponent`), and would not wait for what is
 * being kept on the device, as `updateNow` does.
 */
export const listenForStaleChunks = (): void => {
  if (listeningForChunks) return;
  listeningForChunks = true;
  window.addEventListener("vite:preloadError", (event) => {
    event.preventDefault();
    if (!isSpareOnItsWay()) {
      void updateNow();
      return;
    }
    // the event does not say which part it is about: by the next task `loadSpare` has said so when it was one of its own
    afterDelay(Duration.zero, () => {
      if (!takeSpareFailure()) void updateNow();
    });
  });
};
