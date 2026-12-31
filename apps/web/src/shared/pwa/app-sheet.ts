/**
 * The app's style sheet, loaded without holding the page's first paint (J-16 of the design review of #120). A sheet linked
 * as a stylesheet holds every paint until it has come: on a slow first visit the window stayed the browser's white (or
 * black) for seconds, though the head of the page already said the paper's colour and held the spinner of a long wait.
 * The build links it as a preload that becomes the stylesheet when it has come (`vite.config.ts`, the loadCSS way), so
 * the paper and the spinner are painted from the first byte; and the app is drawn only once the sheet is on, so no frame
 * shows its markup unstyled. A sheet that cannot be had is the page's boot guard's, as a first script that cannot be
 * (`boot-guard.ts`: read again once, then the card with `다시 시도`): the app is then never drawn.
 */

import { fromEventCallback, runBrowser } from "../runtime/index.ts";

/** The mark of the app's style sheet in the built page. */
export const APP_SHEET = "data-app-sheet";

/**
 * Resolves once the app's style sheet is on, whenever that is: before this is asked too. It is read from the link itself,
 * so no load is missed; each load of the link (the preload's, which turns it into the stylesheet, then the stylesheet's)
 * reads it again.
 */
export const appSheetOn = (): Promise<void> => {
  // the dev server links no sheet: its CSS is a `<style>` the app's own script puts in before anything is drawn
  if (import.meta.env.DEV) return Promise.resolve();
  const link = document.querySelector<HTMLLinkElement>(`link[${APP_SHEET}]`);
  if (link === null) throw new Error("the built page links no app style sheet");
  const on = (): boolean => link.rel === "stylesheet" && link.sheet !== null;
  if (on()) return Promise.resolve();
  return runBrowser(
    fromEventCallback<void>((resolve) => {
      const look = (): void => {
        if (!on()) return;
        link.removeEventListener("load", look);
        resolve();
      };
      link.addEventListener("load", look);
      return () => link.removeEventListener("load", look);
    }),
  );
};
