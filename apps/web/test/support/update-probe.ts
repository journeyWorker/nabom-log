/**
 * What the page of the app does to keep itself up to date, as a real browser can be asked: the app's own registration and
 * `updateNow`, built for the browser. The page runs no screen: it counts its own loads (the tab keeps the count across a
 * reload) and can say which build's worker is the active one.
 */
import { registerServiceWorker, updateNow } from "~/shared/pwa/index.ts";

const loads = Number(sessionStorage.getItem("loads") ?? "0") + 1;
sessionStorage.setItem("loads", String(loads));

export const probe = {
  loads: (): number => loads,
  register: (): void => registerServiceWorker(),
  /** The server turned the build away. */
  turnedAway: (): Promise<void> => updateNow(),
  /** Which build the active worker is (the worker says it over a channel), and whether another waits. */
  workers: async (): Promise<{ readonly active: string; readonly waiting: boolean }> => {
    const registration = await navigator.serviceWorker.getRegistration();
    const ask = (worker: ServiceWorker | null | undefined): Promise<string> =>
      new Promise((resolve) => {
        if (worker === null || worker === undefined) return resolve("none");
        const channel = new MessageChannel();
        channel.port1.onmessage = (event) => resolve(String(event.data));
        worker.postMessage({ type: "WHICH" }, [channel.port2]);
      });
    return { active: await ask(registration?.active), waiting: registration?.waiting != null };
  },
};

(globalThis as unknown as { probe: typeof probe }).probe = probe;
