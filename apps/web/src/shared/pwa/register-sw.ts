import { Effect } from "effect";
import { logWarn, runBrowser, tryPromise } from "../runtime/index.ts";
import { keepUpToDate, listenForStaleChunks } from "./auto-update.ts";
import { tellAskFailed } from "./update-report.ts";

/**
 * Registers the build's service worker (`/sw.js`, which `vite-plugin-pwa` builds from `sw.ts`, with
 * `injectRegister: false`: the page registers it itself, as the plugin's documentation shows for a manual registration)
 * so the app's frame is kept on the device and the app opens with no connection (`app.pwa.07`, `app.pwa.09`, `app.pwa.10`).
 *
 * The build only: the dev server's mock server is a service worker of its own on the same scope (`mocks/start.ts`), and
 * two workers cannot answer for one scope. The mock is dev-only and this is build-only, so they never meet.
 *
 * The app keeps itself up to date (`auto-update.ts`, D82): a new build's worker installs and waits (it does not
 * `skipWaiting` by itself and does not claim open pages: `sw.ts`), and the page tells it to
 * take over when the person is not in the middle of something, then draws itself again from it.
 *
 * It is asked again when a sign-out is done (`auth/device.ts`): the server tells the browser to clear what it kept of the
 * origin (`Clear-Site-Data: "storage"`), which takes the worker and its files with it. The files are not a person's, so
 * the login screen asks for the worker at once and its files are kept while the next person signs in, not after.
 * Asking for a worker that is registered changes nothing.
 */
export const registerServiceWorker = (): void => {
  if (!import.meta.env.PROD) return;
  // a page older than the build's files asks for chunks that are gone, whether or not a worker serves it
  listenForStaleChunks();
  if (!("serviceWorker" in navigator)) return;
  const register = (): Promise<void> =>
    runBrowser(
      Effect.gen(function* () {
        let held: ServiceWorkerRegistration | undefined;
        return yield* Effect.gen(function* () {
          // `register` waits for an install that goes on, and a browser may begin a newer build's by itself as it opens the page: what the device has is kept up to date before it is answered
          held = yield* tryPromise(() => navigator.serviceWorker.getRegistration());
          if (held !== undefined) keepUpToDate(held);
          const registered = yield* tryPromise(() =>
            navigator.serviceWorker.register("/sw.js", { scope: "/" }),
          );
          keepUpToDate(registered);
        }).pipe(
          Effect.catchTag("BrowserOperationError", ({ cause }) =>
            Effect.sync(() => {
              // failure-policy: without a worker the app works as it did, only with no frame kept for opening with no connection; the browser's reason is logged
              logWarn("the service worker was not registered", cause);
              void tellAskFailed("register", cause, held);
            }),
          ),
        );
      }),
    );
  // after the page has loaded: the first screen's files are not made to wait for the worker's
  if (document.readyState === "complete") void register();
  else window.addEventListener("load", () => void register(), { once: true });
};
