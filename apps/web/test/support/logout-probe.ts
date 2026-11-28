/**
 * What the page of the app does when the person signs out, as a real browser can be asked: the app's own
 * `startLogout` (the server's sign-out, which the browser answers by clearing what it kept of the origin) and the
 * registration of the worker, built for the browser. The page runs no screen.
 */
import { startLogout } from "~/shared/auth/device.ts";
import { registerServiceWorker } from "~/shared/pwa/index.ts";

export const probe = {
  register: (): void => registerServiceWorker(),
  signOut: (): Promise<"done" | "pending"> => startLogout(),
};

(globalThis as unknown as { probe: typeof probe }).probe = probe;
