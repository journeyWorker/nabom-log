import { onTestFinished, vi } from "vite-plus/test";

/**
 * The browser has a newer build of the app installed and waiting (a registration of the browser is not there in a test).
 * `tookOver()` says whether the page told it to take over: the page is drawn again from it after that.
 */
export const theBrowserHasANewBuild = () => {
  const waiting = Object.assign(new EventTarget(), { state: "installed", postMessage: vi.fn() });
  const registration = Object.assign(new EventTarget(), {
    waiting,
    active: {},
    installing: null,
    update: async () => undefined,
  });
  Object.defineProperty(navigator, "serviceWorker", {
    value: Object.assign(new EventTarget(), {
      controller: {},
      getRegistration: async () => registration,
    }),
    configurable: true,
  });
  onTestFinished(() => void Reflect.deleteProperty(navigator, "serviceWorker"));
  return {
    registration: registration as unknown as ServiceWorkerRegistration,
    tookOver: () => waiting.postMessage.mock.calls.length > 0,
  };
};

/** The same, and the page's own update watches it, as it does the registration of a page that was opened. */
export const aNewBuildIsReady = async (): Promise<{ readonly tookOver: () => boolean }> => {
  const build = theBrowserHasANewBuild();
  // dynamic on purpose, as `openApp`'s are: the update is the open launch's own, and hears what the launch's screens say
  const { keepUpToDate } = await import("~/shared/pwa/auto-update.ts");
  keepUpToDate(build.registration);
  return build;
};
