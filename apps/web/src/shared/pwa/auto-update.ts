/**
 * The app brings itself up to date (D82): the person does not update it and is not asked to. What is kept of the app
 * on the device (its frame, `register-sw.ts`) is a worker of one build; a newer build's worker installs and waits, and
 * it is the page that tells it to take over, when that costs the person nothing.
 *
 * - It looks for a new build whenever the app is seen (the page comes to the front) and every ten minutes while it
 *   stays there.
 * - A worker that waits takes over at once and the page is drawn again from it, unless the person is in the middle of
 *   something: a field with the focus, a finger down (a drag, a press). Then it waits for the field to be left, the
 *   finger to be lifted, or the app to go to the back, and takes over then.
 * - The server turning the app away as too old (`CLIENT_UNSUPPORTED`) does not wait for any of that: the new build is
 *   fetched and the page is drawn again at once (`updateNow`).
 * - A window that heard nothing of it (at the back, frozen) finds its worker changed (`controllerchange`) or a chunk of its
 *   own build gone (`vite:preloadError`): the first draws the page again like any update, once nothing of the person's
 *   is under it; the second at once, like the server turning the build away.
 * - A sign-out clears the worker and the page asks for a new one, which is another registration: it is the one kept
 *   from then on.
 *
 * What is written is not lost by drawing the page again: the writes that wait to be sent are in the device's store
 * (IndexedDB) and the drafts are kept with them. The worker does not claim the open pages (`clients.claim`): a new
 * worker serving files to a page that was drawn from the old build would be asked for names that changed, so the page
 * is drawn again by `reload` after the new worker is active, and it is the new worker's files it loads.
 */

/** How often the app looks for a new build while it is in front of the person. */
export const CHECK_EVERY_MS = 10 * 60_000;
/** The page is not drawn again for an update more than once in this time: a build the server turns away as old must not loop. */
const RELOAD_GAP_MS = 30_000;
const RELOADED_KEY = "nabom.update-reloaded-at";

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

/** The person is doing something that drawing the page again would cut: writing, or a finger down. */
export const isBusy = (): boolean => pressed || isWriting();

const reloadedRecently = (): boolean => {
  try {
    const at = Number(sessionStorage.getItem(RELOADED_KEY));
    return at > 0 && Date.now() - at < RELOAD_GAP_MS;
  } catch {
    // failure-policy: a page that cannot keep the time is not drawn again for an update more than the browser lets it
    return false;
  }
};

const reload = (): void => {
  try {
    sessionStorage.setItem(RELOADED_KEY, String(Date.now()));
  } catch {
    // failure-policy: see `reloadedRecently`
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
const installed = (registration: ServiceWorkerRegistration): Promise<ServiceWorker | undefined> =>
  new Promise((resolve) => {
    if (registration.waiting !== null) return resolve(registration.waiting);
    const coming = registration.installing;
    if (coming === null) return resolve(undefined);
    coming.addEventListener("statechange", () => {
      if (coming.state === "installed") resolve(registration.waiting ?? coming);
      else if (coming.state === "redundant") resolve(undefined);
    });
  });

/**
 * The server says this build is too old for it: the new build is fetched and the page is drawn again, at once and with
 * no question, whatever is in the page (what waits to be sent is on the device). A page that was drawn again for this a
 * moment ago is left as it is.
 */
export const updateNow = async (): Promise<void> => {
  if (!import.meta.env.PROD || reloadedRecently()) return;
  if (!("serviceWorker" in navigator)) return reload();
  const registration = await navigator.serviceWorker.getRegistration();
  if (registration === undefined) return reload();
  try {
    await registration.update();
  } catch {
    // failure-policy: the build could not be looked for; the page is drawn again from what the worker has, which a worker that is newer than the page already holds
  }
  const waiting = await installed(registration);
  if (waiting === undefined) return reload();
  takeOver(waiting);
};

/** The registration the page keeps up to date: a sign-out clears the worker and the page asks for a new one, which is another registration. */
let watching: ServiceWorkerRegistration | undefined;
/** The page was drawn from a build older than the worker that is active now: it is drawn again as soon as nothing of the person's is under it. */
let drawnFromOlder = false;
let pageListening = false;

const look = (): void => {
  // failure-policy: no connection or a server that does not answer is a build not found now; it is looked for again at the next time the app is seen
  void watching?.update().catch(() => undefined);
};

/* a build that waits takes over when nothing of the person's is under the page; otherwise it is asked again when the busy thing ends */
const settle = (): void => {
  const quiet = document.visibilityState === "hidden" || !isBusy();
  if (drawnFromOlder && quiet) return reload();
  const waiting = watching?.waiting;
  // a worker that waits for a worker that is active is a newer build; the first install is installed and not yet active, and takes over by itself
  if (waiting == null || watching?.active === null) return;
  if (quiet) takeOver(waiting);
};
const settleSoon = (): void => void setTimeout(settle, 0);

/** What the page hears whichever registration it keeps: the page seen again, what held the update back ended, the worker that serves it changed. */
const listenOnPage = (): void => {
  if (pageListening) return;
  pageListening = true;
  listenForFingers();
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") look();
    settle();
  });
  // the field is left or the finger is lifted: what held the update back has ended
  document.addEventListener("focusout", settleSoon, true);
  for (const type of ["pointerup", "pointercancel", "touchend", "touchcancel"])
    document.addEventListener(type, settleSoon, true);
  // another window of the app told the worker to take over while this one was at the back or frozen and heard nothing of it: this page is of the older build
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (navigator.serviceWorker.controller === null) return;
    drawnFromOlder = true;
    settle();
  });
  setInterval(() => {
    if (document.visibilityState === "visible") look();
  }, CHECK_EVERY_MS);
};

/** Keeps the registration's build up to date for as long as the page lives; a registration that is another one than before (after a sign-out) is kept from then on. */
export const keepUpToDate = (registration: ServiceWorkerRegistration): void => {
  if (watching === registration) return;
  watching = registration;
  listenOnPage();

  registration.addEventListener("updatefound", () => {
    const coming = registration.installing;
    // the first install is not an update: nothing was drawn from an older build
    const update = registration.active !== null;
    coming?.addEventListener("statechange", () => {
      if (coming.state === "installed") settle();
      /* a page no worker controls (the first open after an install) lets a newer worker take over by itself: it has no waiting, and the page is drawn again when it is active */
      if (coming.state === "activated" && update) {
        drawnFromOlder = true;
        settle();
      }
    });
  });

  // a build that was already waiting when the page opened, and one to look for now
  settle();
  look();
};

let listeningForChunks = false;

/**
 * A file of the page's build that is not there any more (the page is older than the files the server has: its chunk's
 * name was changed by a newer build, and what is answered for the name is the app's own page): the page is drawn again
 * from the newer build at once, as when the server turns the build away.
 */
export const listenForStaleChunks = (): void => {
  if (listeningForChunks) return;
  listeningForChunks = true;
  window.addEventListener("vite:preloadError", (event) => {
    event.preventDefault();
    void updateNow();
  });
};
