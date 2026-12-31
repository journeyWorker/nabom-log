/**
 * How this browser can put the app on the home screen. Android (Chrome) says so with `beforeinstallprompt`, so a
 * button shows only after the event; iOS Safari says nothing, so the steps are shown. An installed app shows neither.
 * The event can come before any screen that shows the guide is open, so it is kept here from the first import.
 */
import { useSyncExternalStore } from "react";

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<unknown>;
}

/* Chrome's own event, which the DOM library does not list */
declare global {
  interface WindowEventMap {
    beforeinstallprompt: InstallPromptEvent;
  }
}

export type InstallMode = "none" | "prompt" | "steps";

let waiting: InstallPromptEvent | null = null;
const listeners = new Set<() => void>();
const emit = (): void => listeners.forEach((listener) => listener());

if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    waiting = event;
    emit();
  });
  window.addEventListener("appinstalled", () => {
    waiting = null;
    emit();
  });
}

const subscribe = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
const read = (): InstallPromptEvent | null => waiting;

/** Opens the browser's own install dialog. The event works once. */
export const promptInstall = async (): Promise<void> => {
  const event = waiting;
  if (event === null) return;
  try {
    await event.prompt();
    await event.userChoice;
  } finally {
    waiting = null;
    emit();
  }
};

const isInstalled = (): boolean =>
  window.matchMedia("(display-mode: standalone)").matches ||
  ("standalone" in navigator && navigator.standalone === true);

/** Safari on an iPhone or iPad (an iPad can say it is a Mac): other iOS browsers are not offered the steps. */
const isIosSafari = (): boolean => {
  const agent = navigator.userAgent;
  const ios =
    /iPhone|iPad|iPod/.test(agent) || (/Macintosh/.test(agent) && navigator.maxTouchPoints > 1);
  return ios && /Safari/.test(agent) && !/CriOS|FxiOS|EdgiOS|OPiOS|DuckDuckGo/.test(agent);
};

export const useInstallMode = (): InstallMode => {
  const event = useSyncExternalStore(subscribe, read, () => null);
  if (isInstalled()) return "none";
  if (event !== null) return "prompt";
  return isIosSafari() ? "steps" : "none";
};
