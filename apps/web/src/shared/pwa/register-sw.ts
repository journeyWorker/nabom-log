/**
 * Registers the build's service worker (`/sw.js`, which `vite-plugin-pwa` makes from `vite.config.ts` with
 * `injectRegister: false`: the page registers it itself, as the plugin's documentation shows for a manual registration)
 * so the app's frame is kept on the device and the app opens with no connection (`app.pwa.07`, `app.pwa.09`, `app.pwa.10`).
 *
 * The build only: the dev server's mock server is a service worker of its own on the same scope (`mocks/start.ts`), and
 * two workers cannot answer for one scope. The mock is dev-only and this is build-only, so they never meet.
 *
 * An update is not applied while the app is in use. A new build's worker installs, then waits: the worker does not
 * `skipWaiting` (only a message asks it to, and nothing sends one) and does not claim open pages (`registerType:
 * "prompt"` in the config), so it takes over when every window and tab of the app has been closed and the app is
 * opened again. Nothing is said on the screen and the page is never reloaded under a person who is writing. Taking
 * the update at once would mean the new worker serving files for a page that was drawn from the old build's (their
 * names change with every build), so the next open is the only moment it is safe.
 *
 * It is asked again when a sign-out is done (`auth/device.ts`): the server tells the browser to clear what it kept of the
 * origin (`Clear-Site-Data: "storage"`), which takes the worker and its files with it. The files are not a person's, so
 * the login screen asks for the worker at once and its files are kept while the next person signs in, not after.
 * Asking for a worker that is registered changes nothing.
 */
import posthog from "posthog-js";
import { posthogEnabled } from "~/routes/__root.tsx";

export const registerServiceWorker = (): void => {
  if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return;
  const register = (): void => {
    // failure-policy: without a worker the app works as it did, only with no frame kept for opening with no connection; the browser's reason is logged
    void navigator.serviceWorker
      .register("/sw.js", { scope: "/" })
      .then(() => {
        if (posthogEnabled) posthog.logger.info("service_worker_registered", { runtime: "browser" });
      })
      .catch((error: unknown) => {
        if (posthogEnabled) posthog.logger.warn("service_worker_registration_failed", { runtime: "browser" });
        console.warn("the service worker was not registered", error);
      });
  };
  // after the page has loaded: the first screen's files are not made to wait for the worker's
  if (document.readyState === "complete") register();
  else window.addEventListener("load", register, { once: true });
};
