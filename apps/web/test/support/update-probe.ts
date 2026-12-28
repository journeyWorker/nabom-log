/**
 * What the page of the app does to keep itself up to date, as a real browser can be asked: the app's own registration and
 * `updateNow`, built for the browser. The page runs no screen: it counts its own loads (the tab keeps the count across a
 * reload), can say whether a newer worker waits, and keeps what the app tells PostHog in place of sending it.
 */
import { registerServiceWorker, updateNow } from "~/shared/pwa/index.ts";
import { type Telemetry, telemetry } from "~/shared/telemetry/telemetry.ts";

const told: Array<Readonly<Record<string, unknown>>> = [];
const track: Telemetry["track"] = (event, props) => void told.push({ event, ...props });
Object.assign(telemetry, { track });

const loads = Number(sessionStorage.getItem("loads") ?? "0") + 1;
sessionStorage.setItem("loads", String(loads));

export const probe = {
  loads: (): number => loads,
  /** The events the app told since this page was opened. */
  told: () => told,
  register: (): void => registerServiceWorker(),
  /** The server turned the build away. */
  turnedAway: (): Promise<void> => updateNow(),
  /** Whether a newer worker waits (the worker is not asked anything: a worker that is asked is at work). */
  workers: async (): Promise<{ readonly waiting: boolean }> => {
    const registration = await navigator.serviceWorker.getRegistration();
    return { waiting: registration?.waiting != null };
  },
};

(globalThis as unknown as { probe: typeof probe }).probe = probe;
