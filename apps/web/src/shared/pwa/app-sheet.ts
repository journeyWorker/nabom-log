/**
 * The app's style sheet, loaded without holding the page's first paint (J-16 of the design review of #120). A sheet linked
 * as a stylesheet holds every paint until it has come: on a slow first visit the window stayed the browser's white (or
 * black) for seconds, though the head of the page already said the paper's colour and held the spinner of a long wait.
 * The build links it as a preload that becomes the stylesheet when it has come (`vite.config.ts`, the loadCSS way), so
 * the paper and the spinner are painted from the first byte; and the app is drawn only once the sheet is on, so no frame
 * shows its markup unstyled.
 */

/** The mark of the app's style sheet in the built page. */
export const APP_SHEET = "data-app-sheet";

/**
 * Resolves once the app's style sheet is on. Under the dev server there is no such link: the sheet comes with the
 * script that asks, before anything is drawn.
 */
export const appSheetOn = (): Promise<void> => {
  const link = document.querySelector<HTMLLinkElement>(`link[${APP_SHEET}]`);
  if (link === null) return Promise.resolve();
  const on = (): boolean => link.rel === "stylesheet" && link.sheet !== null;
  if (on()) return Promise.resolve();
  return new Promise((resolve) => {
    /* the preload's load turns it into the stylesheet (its own `onload`), and the stylesheet's load puts it on */
    const look = (): void => {
      if (!on()) return;
      link.removeEventListener("load", look);
      resolve();
    };
    link.addEventListener("load", look);
    // failure-policy: a sheet that cannot be had leaves the app drawn without it, as a stylesheet link that fails did
    link.addEventListener("error", () => resolve(), { once: true });
  });
};
